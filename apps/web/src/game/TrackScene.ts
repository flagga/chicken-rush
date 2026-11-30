import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { clonePlayer, createPlayer, stepPlayer, type PlayerState, type SimContext } from '@chicken-rush/game-core';
import { ChickenView, dust } from './render';
import { LevelView, preloadLevelArt } from './level/LevelView';
import { KeyboardInput } from './keyboard';

/**
 * Solo renderer for the shared simulation (sandbox / later training). Phaser only draws and samples the keyboard;
 * all movement comes from game-core's fixed-step `stepPlayer`, interpolated between ticks.
 */
export class TrackScene extends Phaser.Scene {
  private ctx!: SimContext;
  private player!: PlayerState;
  private prev!: PlayerState;
  private tick = 0;
  private accumulator = 0;
  private showCollider = false;
  /** The run (clock, moving obstacles) starts with the first key press. */
  private started = false;
  private lookAhead = 0;

  private keyboard!: KeyboardInput;
  private levelView!: LevelView;
  private chicken!: ChickenView;
  private colliderBox!: Phaser.GameObjects.Rectangle;
  private hud!: Phaser.GameObjects.Text;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;

  constructor() {
    super('track');
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
  }

  init(data: { ctx: SimContext }): void {
    this.ctx = data.ctx;
  }

  /** Swap the build (e.g. from the sandbox panel) and restart the run. */
  setContext(ctx: SimContext): void {
    this.ctx = ctx;
    this.chicken?.destroy();
    this.chicken = new ChickenView(this, 0xfafafa, ctx.stats.speed);
    this.cameras.main.startFollow(this.chicken.container, true, 0.15, 0.12, 0, 40);
    this.resetRun();
  }

  create(): void {
    const { level } = this.ctx.level;
    this.cameras.main.setBounds(0, 0, level.bounds.width, level.bounds.height);
    this.cameras.main.setBackgroundColor('#bfe6ff');
    this.levelView = new LevelView(this, this.ctx.level);
    this.chicken = new ChickenView(this, 0xfafafa, this.ctx.stats.speed);
    this.colliderBox = this.add.rectangle(0, 0, 1, 1).setStrokeStyle(2, 0xff00ff).setOrigin(0, 0).setDepth(6).setVisible(false);

    this.staminaBar = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.hud = this.add.text(12, 10, '', { fontFamily: 'monospace', fontSize: '14px', color: '#1b1b1b', backgroundColor: '#ffffffcc', padding: { x: 6, y: 3 } }).setScrollFactor(0).setDepth(10);
    this.banner = this.add
      .text(this.scale.width / 2, 80, '', { fontFamily: 'sans-serif', fontSize: '28px', color: '#1b1b1b', backgroundColor: '#fff8e1', padding: { x: 16, y: 8 } })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10)
      .setVisible(false);

    this.keyboard = new KeyboardInput(this);
    this.keyboard.onKey('R', () => this.resetRun());
    this.keyboard.onKey('C', () => {
      this.showCollider = !this.showCollider;
      this.colliderBox.setVisible(this.showCollider);
    });

    this.resetRun();
    this.cameras.main.startFollow(this.chicken.container, true, 0.15, 0.12, 0, 40);
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.ctx.config.physics.tickRate;
    // Clamp so a long frame (tab in background) cannot trigger a spiral of catch-up ticks.
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      const input = this.keyboard.sample();
      if (!this.started && (input.left || input.right || input.jump)) this.started = true;
      this.accumulator -= dtMs;
      if (!this.started) continue;
      this.prev = clonePlayer(this.player);
      stepPlayer(this.player, input, this.ctx, this.tick++);
      if (this.player.grounded && this.player.sprinting && this.tick % 6 === 0) {
        const { width, height } = this.ctx.config.physics.collider;
        dust(this, this.player.x + width / 2 - this.player.facing * 10, this.player.y + height, 1);
      }
    }
    this.render(this.started ? this.accumulator / dtMs : 1, deltaMs / 1000);
  }

  private resetRun(): void {
    this.player = createPlayer(this.ctx);
    this.prev = clonePlayer(this.player);
    this.tick = 0;
    this.accumulator = 0;
    this.started = false;
    this.banner?.setText('Laufen oder springen zum Starten').setVisible(true);
    // Jump straight to the start instead of panning back across the whole track.
    this.cameras.main.centerOn(this.player.x, this.player.y);
  }

  private render(alpha: number, frameSeconds: number): void {
    const p = this.player;
    const { width: cw, height: ch } = this.ctx.config.physics.collider;
    // Do not interpolate across a respawn teleport.
    const teleported = Math.abs(p.x - this.prev.x) > 100 || Math.abs(p.y - this.prev.y) > 100;
    const x = teleported ? p.x : Phaser.Math.Linear(this.prev.x, p.x, alpha);
    const y = teleported ? p.y : Phaser.Math.Linear(this.prev.y, p.y, alpha);

    this.chicken.update(
      { feetX: x + cw / 2, feetY: y + ch, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, sprinting: p.sprinting, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished' },
      frameSeconds,
    );
    this.colliderBox.setPosition(x, y).setSize(cw, ch);

    // Camera looks ahead in the running direction so the player sees what comes next.
    const speedRatio = Math.min(1.6, Math.abs(p.vx) / this.ctx.stats.speed);
    this.lookAhead = Phaser.Math.Linear(this.lookAhead, p.facing * 140 * Math.min(1, speedRatio + 0.3), Math.min(1, frameSeconds * 2.5));
    this.cameras.main.setFollowOffset(-this.lookAhead, 40);

    this.levelView.update((this.tick - 1 + alpha) / this.ctx.config.physics.tickRate);
    this.levelView.setCheckpoints(p.checkpoint);
    this.drawHud();
  }

  private drawHud(): void {
    const p = this.player;
    const rate = this.ctx.config.physics.tickRate;
    const elapsed = (p.finishTick ?? this.tick) / rate;
    const cps = this.ctx.level.level.checkpoints.length;
    this.hud.setText(
      [
        `Zeit ${elapsed.toFixed(2)} s   Checkpoint ${p.checkpoint}/${cps}   Abstürze ${p.deaths}`,
        `Fortschritt ${Math.round((p.progress / this.ctx.level.pathLength) * 100)} %   Speed ${Math.round(Math.abs(p.vx))} px/s${p.sprinting ? ' (Sprint)' : ''}`,
      ].join('\n'),
    );
    const max = this.ctx.stats.stamina;
    this.staminaBar.clear().fillStyle(0x000000, 0.25).fillRect(12, 60, 200, 10).fillStyle(p.exhausted ? 0xe53935 : 0x43a047).fillRect(12, 60, (200 * p.stamina) / max, 10);
    if (p.status === 'finished' && !this.banner.text.startsWith('Ziel')) {
      this.banner.setText(`Ziel! ${elapsed.toFixed(2)} s – R für Neustart`).setVisible(true);
    } else if (this.started && p.status !== 'finished' && this.banner.visible) {
      this.banner.setVisible(false);
    }
  }
}
