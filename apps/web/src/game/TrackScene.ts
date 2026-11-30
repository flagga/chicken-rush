import Phaser from 'phaser';
import { preloadChickenAtlas } from './rig/ChickenRig';
import { clonePlayer, createPlayer, stepPlayer, type PlayerState, type SimContext } from '@chicken-rush/game-core';
import { ChickenView } from './render';
import { LevelView, preloadLevelArt } from './level/LevelView';
import { preloadWelcomeSigns } from './level/WelcomeSigns';
import { KeyboardInput } from './keyboard';
import { confetti, preloadFx } from './fx';
import { Hud } from './Hud';
import { finishSound, preloadSfx } from '../audio';
import { CameraLook, setupCamera } from './view';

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
  private readonly look = new CameraLook();

  private keyboard!: KeyboardInput;
  private levelView!: LevelView;
  private chicken!: ChickenView;
  private colliderBox!: Phaser.GameObjects.Rectangle;
  private hud!: Hud;
  private finished = false;

  constructor() {
    super('track');
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadWelcomeSigns(this, this.ctx.level.level);
    preloadFx(this, this.ctx.config.specialItems.map((s) => s.id));
  }

  init(data: { ctx: SimContext }): void {
    this.ctx = data.ctx;
  }

  /** Swap the build (e.g. from the sandbox panel) and restart the run. */
  setContext(ctx: SimContext): void {
    this.ctx = ctx;
    this.chicken?.destroy();
    this.chicken = new ChickenView(this, 0xfafafa, ctx.stats.speed, undefined, undefined, { local: true });
    this.cameras.main.startFollow(this.chicken.container, false, 0.15, 0.12, 0, 40);
    this.resetRun();
  }

  create(): void {
    const { level } = this.ctx.level;
    setupCamera(this, level.bounds).setBackgroundColor('#bfe6ff');
    this.levelView = new LevelView(this, this.ctx.level);
    this.chicken = new ChickenView(this, 0xfafafa, this.ctx.stats.speed, undefined, undefined, { local: true });
    this.colliderBox = this.add.rectangle(0, 0, 1, 1).setStrokeStyle(2, 0xff00ff).setOrigin(0, 0).setDepth(6).setVisible(false);
    preloadSfx();
    this.hud = new Hud(this, { progress: true });

    this.keyboard = new KeyboardInput(this);
    this.keyboard.onKey('R', () => this.resetRun());
    this.keyboard.onKey('C', () => {
      this.showCollider = !this.showCollider;
      this.colliderBox.setVisible(this.showCollider);
    });

    this.cameras.main.startFollow(this.chicken.container, false, 0.15, 0.12, 0, 40);
    this.resetRun();
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.ctx.config.physics.tickRate;
    // Clamp so a long frame (tab in background) cannot trigger a spiral of catch-up ticks.
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      const input = this.keyboard.sample();
      if (!this.started && (input.left || input.right || input.jump)) {
        this.started = true;
        this.hud.showKeys(false);
      }
      this.accumulator -= dtMs;
      if (!this.started) continue;
      this.prev = clonePlayer(this.player);
      stepPlayer(this.player, input, this.ctx, this.tick++);
    }
    this.render(this.started ? this.accumulator / dtMs : 1, deltaMs / 1000);
  }

  private resetRun(): void {
    this.player = createPlayer(this.ctx);
    this.prev = clonePlayer(this.player);
    this.tick = 0;
    this.accumulator = 0;
    this.started = false;
    this.finished = false;
    this.hud?.resetFinish();
    this.hud?.showKeys(true);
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
      { feetX: x + cw / 2, feetY: y + ch, vx: p.vx, vy: p.vy, facing: p.facing, grounded: p.grounded, gliding: p.gliding, dead: p.status === 'dead', celebrating: p.status === 'finished', golden: p.status === 'finished' && this.levelView.goldenNest !== null },
      frameSeconds,
    );
    this.colliderBox.setPosition(x, y).setSize(cw, ch);

    // Camera looks ahead in the running direction and down while falling; cuts to the checkpoint after a respawn.
    const o = this.look.update(p, this.ctx.stats.speed, frameSeconds);
    this.cameras.main.setFollowOffset(-o.x, -o.y);
    this.look.respawn(this.cameras.main, p.status === 'dead', { x: x + cw / 2 + o.x, y: y + ch + o.y });

    this.levelView.update((this.tick - 1 + alpha) / this.ctx.config.physics.tickRate);
    this.levelView.setCheckpoints(p.checkpoint);
    this.drawHud(x + cw / 2, y);
  }

  /** HUD values; `feetX`/`top` place the finish confetti. */
  private drawHud(feetX: number, top: number): void {
    const p = this.player;
    const rate = this.ctx.config.physics.tickRate;
    const elapsed = (p.finishTick ?? this.tick) / rate;
    const cps = this.ctx.level.level.checkpoints.length;
    this.hud.time(elapsed);
    this.hud.info(`Checkpoint ${p.checkpoint}/${cps} · Abstürze ${p.deaths}`);
    const { spawn, finish, checkpoints } = this.ctx.level.level;
    const ratio = (px: number) => (px - spawn.x) / (finish.x - spawn.x || 1);
    this.hud.progress([{ ratio: ratio(feetX), color: 0xffd54f, me: true }], checkpoints.map((cp) => ratio(cp.spawn.x)));
    this.hud.corner(`Fortschritt ${Math.round((p.progress / this.ctx.level.pathLength) * 100)} % · ${Math.round(Math.abs(p.vx))} px/s`);
    if (p.status === 'finished' && !this.finished) {
      this.finished = true;
      this.hud.finish(`${elapsed.toFixed(2)} s`, null);
      this.levelView.crown();
      confetti(this, feetX, top - 40);
      finishSound();
    }
  }
}
