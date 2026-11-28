import Phaser from 'phaser';
import {
  animationState,
  clonePlayer,
  createPlayer,
  movedRect,
  stepPlayer,
  type InputFrame,
  type PlayerState,
  type SimContext,
} from '@chicken-rush/game-core';

/**
 * Solo renderer for the shared simulation. Phaser only draws and samples the keyboard;
 * all movement comes from game-core's fixed-step `stepPlayer`, interpolated between ticks.
 * Placeholder graphics until the final cartoon assets (M7).
 */

const COLORS = {
  ground: 0x8d6e63,
  grass: 0x7cb342,
  ice: 0xb3e5fc,
  conveyor: 0x546e7a,
  plank: 0xc28e5c,
  moving: 0xff9800,
  hazard: 0xe53935,
  checkpoint: 0xffeb3b,
  checkpointDone: 0x66bb6a,
  chicken: 0xfafafa,
};

// The sprite is deliberately larger than the collider; collision uses only config.physics.collider.
const SPRITE = { width: 40, height: 44 };

export class TrackScene extends Phaser.Scene {
  private ctx!: SimContext;
  private player!: PlayerState;
  private prev!: PlayerState;
  private tick = 0;
  private accumulator = 0;
  private jumpLatch = false;
  private showCollider = false;

  private keys!: Record<'left' | 'right' | 'a' | 'd' | 'jump' | 'sprint' | 'reset' | 'collider', Phaser.Input.Keyboard.Key>;
  private dynamic!: Phaser.GameObjects.Graphics;
  private checkpointGfx!: Phaser.GameObjects.Graphics;
  private chicken!: Phaser.GameObjects.Container;
  private colliderBox!: Phaser.GameObjects.Rectangle;
  private hud!: Phaser.GameObjects.Text;
  private staminaBar!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;

  private readonly onBlur = () => this.releaseKeys();
  private readonly onVisibility = () => document.hidden && this.releaseKeys();

  constructor() {
    super('track');
  }

  init(data: { ctx: SimContext }): void {
    this.ctx = data.ctx;
  }

  /** Swap the build (e.g. from the sandbox panel) and restart the run. */
  setContext(ctx: SimContext): void {
    this.ctx = ctx;
    this.resetRun();
  }

  create(): void {
    const { level } = this.ctx.level;
    this.cameras.main.setBounds(0, 0, level.bounds.width, level.bounds.height);
    this.cameras.main.setBackgroundColor('#bfe6ff');
    this.drawStatic();
    this.checkpointGfx = this.add.graphics();
    this.dynamic = this.add.graphics();
    this.chicken = this.buildChicken();
    this.colliderBox = this.add.rectangle(0, 0, 1, 1).setStrokeStyle(2, 0xff00ff).setOrigin(0, 0).setDepth(6).setVisible(false);

    this.staminaBar = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.hud = this.add.text(12, 10, '', { fontFamily: 'monospace', fontSize: '14px', color: '#1b1b1b' }).setScrollFactor(0).setDepth(10);
    this.banner = this.add
      .text(this.scale.width / 2, 80, '', { fontFamily: 'sans-serif', fontSize: '28px', color: '#1b1b1b', backgroundColor: '#fff8e1', padding: { x: 16, y: 8 } })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(10)
      .setVisible(false);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: kb.addKey(K.LEFT),
      right: kb.addKey(K.RIGHT),
      a: kb.addKey(K.A),
      d: kb.addKey(K.D),
      jump: kb.addKey(K.SPACE),
      sprint: kb.addKey(K.SHIFT),
      reset: kb.addKey(K.R),
      collider: kb.addKey(K.C),
    };
    // No page scrolling while playing.
    kb.addCapture([K.SPACE, K.UP, K.DOWN, K.LEFT, K.RIGHT, K.TAB]);
    // A tap shorter than one tick must still count as a jump press.
    this.keys.jump.on('down', () => (this.jumpLatch = true));
    this.keys.reset.on('down', () => this.resetRun());
    this.keys.collider.on('down', () => {
      this.showCollider = !this.showCollider;
      this.colliderBox.setVisible(this.showCollider);
    });

    // Tab switch / focus loss must not leave keys stuck "down".
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('blur', this.onBlur);
      document.removeEventListener('visibilitychange', this.onVisibility);
    });

    this.resetRun();
    this.cameras.main.startFollow(this.chicken, true, 0.12, 0.12, 0, 40);
  }

  override update(_time: number, deltaMs: number): void {
    const dtMs = 1000 / this.ctx.config.physics.tickRate;
    // Clamp so a long frame (tab in background) cannot trigger a spiral of catch-up ticks.
    this.accumulator += Math.min(deltaMs, 250);
    while (this.accumulator >= dtMs) {
      this.prev = clonePlayer(this.player);
      stepPlayer(this.player, this.sampleInput(), this.ctx, this.tick++);
      this.accumulator -= dtMs;
    }
    this.render(this.accumulator / dtMs);
  }

  private sampleInput(): InputFrame {
    const k = this.keys;
    const input: InputFrame = {
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
      jump: k.jump.isDown || this.jumpLatch,
      sprint: k.sprint.isDown,
    };
    this.jumpLatch = false;
    return input;
  }

  private releaseKeys(): void {
    this.input.keyboard?.resetKeys();
    this.jumpLatch = false;
  }

  private resetRun(): void {
    this.player = createPlayer(this.ctx);
    this.prev = clonePlayer(this.player);
    this.tick = 0;
    this.accumulator = 0;
    this.banner?.setVisible(false);
  }

  private render(alpha: number): void {
    const p = this.player;
    const { width: cw, height: ch } = this.ctx.config.physics.collider;
    // Do not interpolate across a respawn teleport.
    const teleported = Math.abs(p.x - this.prev.x) > 100 || Math.abs(p.y - this.prev.y) > 100;
    const x = teleported ? p.x : Phaser.Math.Linear(this.prev.x, p.x, alpha);
    const y = teleported ? p.y : Phaser.Math.Linear(this.prev.y, p.y, alpha);

    this.chicken.setPosition(x + cw / 2, y + ch);
    this.chicken.setScale(p.facing, 1);
    this.chicken.setAlpha(p.status === 'dead' ? 0.3 : 1);
    const anim = animationState(p);
    const body = this.chicken.getAt(0) as Phaser.GameObjects.Ellipse;
    body.setScale(1, anim === 'jump' ? 1.08 : anim === 'fall' ? 0.94 : 1);
    this.colliderBox.setPosition(x, y).setSize(cw, ch);

    this.drawDynamic((this.tick - 1 + alpha) / this.ctx.config.physics.tickRate);
    this.drawCheckpoints();
    this.drawHud();
  }

  private drawStatic(): void {
    const { level } = this.ctx.level;
    const g = this.add.graphics();
    for (const s of level.solids) {
      if (s.oneWay) {
        g.fillStyle(COLORS.plank).fillRect(s.x, s.y, s.w, Math.min(s.h, 10));
        continue;
      }
      const color = s.surface === 'ice' ? COLORS.ice : s.surface === 'conveyor' ? COLORS.conveyor : COLORS.ground;
      g.fillStyle(color).fillRect(s.x, s.y, s.w, s.h);
      if (s.surface === 'normal') g.fillStyle(COLORS.grass).fillRect(s.x, s.y, s.w, 6);
      if (s.surface === 'conveyor') {
        const dir = Math.sign(s.conveyorSpeed);
        g.fillStyle(0xffffff, 0.7);
        for (let ax = s.x + 20; ax < s.x + s.w - 20; ax += 40) {
          g.fillTriangle(ax - 6 * dir, s.y + 3, ax - 6 * dir, s.y + 13, ax + 6 * dir, s.y + 8);
        }
      }
    }
    const f = level.finish;
    for (let i = 0; i < f.h / 10; i++) {
      for (let j = 0; j < f.w / 10; j++) {
        g.fillStyle((i + j) % 2 ? 0x000000 : 0xffffff, 0.8).fillRect(f.x + j * 10, f.y + i * 10, 10, 10);
      }
    }
    for (const d of level.decorations) {
      if (d.label) this.add.text(d.x, d.y, d.label, { fontFamily: 'sans-serif', fontSize: '16px', color: '#37474f' });
    }
  }

  private drawCheckpoints(): void {
    const g = this.checkpointGfx.clear();
    this.ctx.level.level.checkpoints.forEach((cp, i) => {
      const done = i < this.player.checkpoint;
      g.fillStyle(done ? COLORS.checkpointDone : COLORS.checkpoint, 0.35).fillRect(cp.x, cp.y, cp.w, cp.h);
      g.fillStyle(done ? COLORS.checkpointDone : COLORS.checkpoint).fillRect(cp.x + cp.w / 2 - 2, cp.y, 4, cp.h);
    });
  }

  private drawDynamic(t: number): void {
    const g = this.dynamic.clear();
    const { level } = this.ctx.level;
    for (const mp of level.movingPlatforms) {
      const r = movedRect(mp, mp.motion, t);
      g.fillStyle(COLORS.moving).fillRect(r.x, r.y, r.w, r.h);
    }
    for (const hz of level.hazards) {
      const r = movedRect(hz, hz.motion, t);
      g.fillStyle(COLORS.hazard);
      if (hz.kind === 'saw') {
        g.fillCircle(r.x + r.w / 2, r.y + r.h / 2, r.w / 2);
      } else {
        const n = Math.max(1, Math.round(r.w / 10));
        for (let i = 0; i < n; i++) {
          const sx = r.x + (i * r.w) / n;
          g.fillTriangle(sx, r.y + r.h, sx + r.w / n / 2, r.y, sx + r.w / n, r.y + r.h);
        }
      }
    }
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
    this.staminaBar
      .clear()
      .fillStyle(0x000000, 0.25)
      .fillRect(12, 52, 200, 10)
      .fillStyle(p.exhausted ? 0xe53935 : 0x43a047)
      .fillRect(12, 52, (200 * p.stamina) / max, 10);
    if (p.status === 'finished' && !this.banner.visible) {
      this.banner.setText(`Ziel! ${elapsed.toFixed(2)} s – R für Neustart`).setVisible(true);
    }
  }

  private buildChicken(): Phaser.GameObjects.Container {
    const { width: w, height: h } = SPRITE;
    // Origin at the feet (bottom centre), so sprite size never shifts the collider.
    const body = this.add.ellipse(0, -h / 2 + 2, w, h - 4, COLORS.chicken).setStrokeStyle(2, 0x5d4037);
    const comb = this.add.triangle(2, -h + 2, 0, 8, 6, 0, 12, 8, 0xe53935);
    const eye = this.add.circle(8, -h + 14, 3, 0x212121);
    const beak = this.add.triangle(w / 2 + 2, -h + 20, 0, 0, 10, 4, 0, 8, 0xffa000);
    const legL = this.add.rectangle(-6, -1, 3, 6, 0xffa000);
    const legR = this.add.rectangle(6, -1, 3, 6, 0xffa000);
    return this.add.container(0, 0, [body, comb, eye, beak, legL, legR]).setDepth(5);
  }
}
