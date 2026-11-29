import Phaser from 'phaser';
import { movedRect, type CompiledLevel } from '@chicken-rush/game-core';
import type { GameConfig } from '@chicken-rush/protocol';
import { buildAppearance, colorHex, type Appearance } from './appearance';

/** Shared placeholder rendering for the sandbox and the race (final cartoon assets follow in M7). */

export const COLORS = {
  ground: 0x8d6e63,
  grass: 0x7cb342,
  ice: 0xb3e5fc,
  conveyor: 0x546e7a,
  plank: 0xc28e5c,
  moving: 0xff9800,
  hazard: 0xe53935,
  checkpoint: 0xffeb3b,
  checkpointDone: 0x66bb6a,
};

const CHICKEN_PALETTE = [0xfafafa, 0xffe082, 0xffab91, 0xb39ddb, 0x90caf9, 0xa5d6a7, 0xf48fb1, 0xbcaaa4, 0xffcc80, 0x80deea];

export function chickenColor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CHICKEN_PALETTE[h % CHICKEN_PALETTE.length]!;
}

export function drawStaticLevel(scene: Phaser.Scene, compiled: CompiledLevel): void {
  const { level } = compiled;
  const g = scene.add.graphics();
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
      for (let ax = s.x + 20; ax < s.x + s.w - 20; ax += 40) g.fillTriangle(ax - 6 * dir, s.y + 3, ax - 6 * dir, s.y + 13, ax + 6 * dir, s.y + 8);
    }
  }
  const f = level.finish;
  for (let i = 0; i < f.h / 10; i++) {
    for (let j = 0; j < f.w / 10; j++) g.fillStyle((i + j) % 2 ? 0x000000 : 0xffffff, 0.8).fillRect(f.x + j * 10, f.y + i * 10, 10, 10);
  }
  for (const d of level.decorations) {
    if (d.label) scene.add.text(d.x, d.y, d.label, { fontFamily: 'sans-serif', fontSize: '16px', color: '#37474f' });
  }
}

export function drawCheckpoints(g: Phaser.GameObjects.Graphics, compiled: CompiledLevel, reached: number): void {
  g.clear();
  compiled.level.checkpoints.forEach((cp, i) => {
    const done = i < reached;
    g.fillStyle(done ? COLORS.checkpointDone : COLORS.checkpoint, 0.35).fillRect(cp.x, cp.y, cp.w, cp.h);
    g.fillStyle(done ? COLORS.checkpointDone : COLORS.checkpoint).fillRect(cp.x + cp.w / 2 - 2, cp.y, 4, cp.h);
  });
}

/** Moving platforms and hazards at race time `t` (seconds), same function of time as the simulation. */
export function drawDynamic(g: Phaser.GameObjects.Graphics, compiled: CompiledLevel, t: number): void {
  g.clear();
  const { level } = compiled;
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

export function dust(scene: Phaser.Scene, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const puff = scene.add.circle(x, y - 2, Phaser.Math.Between(3, 6), 0xffffff, 0.8).setDepth(4);
    scene.tweens.add({
      targets: puff,
      x: x + Phaser.Math.Between(-28, 28),
      y: y - Phaser.Math.Between(4, 18),
      alpha: 0,
      scale: 0.3,
      duration: Phaser.Math.Between(250, 450),
      onComplete: () => puff.destroy(),
    });
  }
}

/** What a chicken looks like this frame; feet position (bottom centre) in world px. */
export interface ChickenPose {
  feetX: number;
  feetY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  sprinting: boolean;
  gliding: boolean;
  dead: boolean;
  faded?: boolean;
  bubble?: boolean;
  shield?: boolean;
  knockback?: boolean;
}

// Deliberately larger than the collider; collision uses only config.physics.collider.
const SPRITE = { width: 40, height: 44 };

/** Placeholder cartoon chicken with purely cosmetic animation (run bob, lean, squash, wing flap). */
export interface ChickenLook {
  config: GameConfig;
  appearance: Appearance;
}

export class ChickenView {
  readonly container: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Ellipse;
  private readonly base: Phaser.GameObjects.GameObject[];
  private extras: Phaser.GameObjects.GameObject[] = [];
  private readonly wing: Phaser.GameObjects.Ellipse;
  private readonly legL: Phaser.GameObjects.Rectangle;
  private readonly legR: Phaser.GameObjects.Rectangle;
  private readonly aura: Phaser.GameObjects.Arc;
  private readonly label: Phaser.GameObjects.Text | null;
  private color: number;
  private squash = 0;
  private runPhase = 0;
  private wasGrounded = true;

  constructor(
    private readonly scene: Phaser.Scene,
    color: number,
    private readonly speedRef: number,
    name?: string,
    look?: ChickenLook,
  ) {
    this.color = color;
    const { width: w, height: h } = SPRITE;
    this.body = scene.add.ellipse(0, -h / 2 + 2, w, h - 4, color).setStrokeStyle(2, 0x5d4037);
    const eye = scene.add.circle(8, -h + 14, 3, 0x212121);
    const beak = scene.add.triangle(w / 2 + 2, -h + 20, 0, 0, 10, 4, 0, 8, 0xffa000);
    this.legL = scene.add.rectangle(-6, -1, 3, 6, 0xffa000);
    this.legR = scene.add.rectangle(6, -1, 3, 6, 0xffa000);
    this.wing = scene.add.ellipse(-4, -h / 2 + 2, 18, 12, 0xeeeeee).setStrokeStyle(2, 0x5d4037).setOrigin(0.8, 0.3);
    this.aura = scene.add.circle(0, -h / 2, 32).setStrokeStyle(3, 0x4fc3f7, 0.9).setVisible(false);
    this.base = [this.legL, this.legR, this.body, eye, beak, this.wing];
    this.container = scene.add.container(0, 0).setDepth(5);
    if (look) this.setLook(look);
    else this.compose([], [scene.add.triangle(2, -h + 2, 0, 8, 6, 0, 12, 8, 0xe53935)]);
    this.label = name
      ? scene.add.text(0, 0, name, { fontFamily: 'sans-serif', fontSize: '12px', color: '#1b1b1b', backgroundColor: '#ffffffaa', padding: { x: 3, y: 1 } }).setOrigin(0.5, 1).setDepth(6)
      : null;
  }

  /** Colour, hair, cosmetics and visible equipment; can be changed live (editor preview). */
  setLook(look: ChickenLook): void {
    this.color = colorHex(look.config, look.appearance.color);
    this.body.setFillStyle(this.color);
    const parts = buildAppearance(this.scene, look.config, look.appearance);
    this.compose(parts.behind, parts.front);
  }

  private compose(behind: Phaser.GameObjects.GameObject[], front: Phaser.GameObjects.GameObject[]): void {
    this.extras.forEach((e) => e.destroy());
    this.extras = [...behind, ...front];
    this.container.removeAll(false);
    this.container.add([...behind, ...this.base, ...front, this.aura]);
  }

  update(pose: ChickenPose, frameSeconds: number): void {
    const moving = pose.grounded && Math.abs(pose.vx) > 5;
    const airborne = !pose.grounded && !pose.dead;
    if (!this.wasGrounded && pose.grounded && !pose.dead) {
      this.squash = 0.8;
      dust(this.scene, pose.feetX, pose.feetY, 6);
    } else if (this.wasGrounded && !pose.grounded && pose.vy < 0) {
      this.squash = -0.6;
      dust(this.scene, pose.feetX, pose.feetY, 4);
    }
    this.wasGrounded = pose.grounded;

    const speedRatio = Math.min(1.6, Math.abs(pose.vx) / this.speedRef);
    this.runPhase += frameSeconds * (moving ? 14 + 8 * speedRatio : 0);
    this.squash *= Math.pow(0.0005, frameSeconds);
    const squashY = 1 - 0.28 * Math.max(0, this.squash) + 0.15 * Math.max(0, -this.squash) + (airborne && pose.vy < 0 ? 0.06 : 0);
    const bob = moving ? Math.abs(Math.sin(this.runPhase)) * -4 : 0;

    this.container.setPosition(pose.feetX, pose.feetY + bob);
    this.container.setScale(pose.facing * (2 - squashY), squashY);
    this.container.setRotation(pose.knockback ? pose.facing * -0.5 : moving ? pose.facing * 0.12 * speedRatio : 0);
    this.container.setAlpha(pose.dead || pose.faded ? 0.35 : 1);
    this.body.setFillStyle(pose.sprinting ? 0xfff3e0 : this.color);
    const flap = airborne ? Math.sin(this.scene.time.now / (pose.gliding ? 160 : 45)) : 0;
    this.wing.setScale(1, pose.gliding ? 1.4 : 1 + 0.5 * flap).setRotation(pose.gliding ? -0.9 : -0.3 + 0.6 * flap);
    this.legL.setY(-1 + (moving ? Math.sin(this.runPhase) * 3 : 0));
    this.legR.setY(-1 + (moving ? -Math.sin(this.runPhase) * 3 : 0));
    this.aura.setVisible(Boolean(pose.bubble || pose.shield)).setStrokeStyle(3, pose.bubble ? 0x4fc3f7 : 0xffd54f, 0.9);
    this.label?.setPosition(pose.feetX, pose.feetY - SPRITE.height - 6).setAlpha(pose.faded ? 0.5 : 1);
  }

  /** Wing flap attack animation. */
  flapAttack(): void {
    this.scene.tweens.add({ targets: this.wing, rotation: 1.2, scaleY: 1.8, duration: 80, yoyo: true });
  }

  destroy(): void {
    this.container.destroy();
    this.label?.destroy();
  }
}
