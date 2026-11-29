import Phaser from 'phaser';
import { movedRect, type CompiledLevel } from '@chicken-rush/game-core';
import type { GameConfig } from '@chicken-rush/protocol';
import { colorHex, type Appearance } from './appearance';
import { ChickenRig, type RigAppearance } from './rig/ChickenRig';
import { chickenAssets } from './rig/chicken-assets';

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
  /** Finished the race: plays the celebration. */
  celebrating?: boolean;
}

export interface ChickenLook {
  config: GameConfig;
  appearance: Appearance;
}

/** Rig appearance from the game's look: colour id → hex for the masks, zone rule for cosmetics vs. equipment. */
export function rigAppearance(look: ChickenLook | undefined, fallbackColor: number): RigAppearance {
  if (!look) return { color: fallbackColor, hair: 'comb', cosmetics: [], items: [] };
  const { config, appearance: a } = look;
  // Functional equipment wins over a cosmetic that uses the same body zone (GAME_DESIGN §5).
  const covered = new Set(a.equipment.flatMap((id) => config.equipment.find((e) => e.id === id)?.zones ?? []));
  const cosmetics = a.accessories.filter((id) => {
    const zone = config.cosmetics.accessories.find((c) => c.id === id)?.zone;
    return zone !== undefined && !covered.has(zone);
  });
  return { color: colorHex(config, a.color), hair: a.hair, cosmetics, items: a.equipment };
}

/**
 * A chicken in the world: the modular PNG rig (ChickenRig) plus game-side extras (name label, protection aura,
 * landing dust, squash). Chooses the animation from the simulation state; the collider is never affected.
 */
export class ChickenView {
  readonly container: Phaser.GameObjects.Container;
  readonly rig: ChickenRig;
  private readonly aura: Phaser.GameObjects.Arc;
  private readonly label: Phaser.GameObjects.Text | null;
  private readonly fallbackColor: number;
  private squash = 0;
  private wasGrounded = true;
  private wasKnocked = false;

  constructor(
    private readonly scene: Phaser.Scene,
    color: number,
    private readonly speedRef: number,
    name?: string,
    look?: ChickenLook,
  ) {
    this.fallbackColor = color;
    this.rig = new ChickenRig(scene, chickenAssets);
    this.rig.setAppearance(rigAppearance(look, color));
    const height = chickenAssets.rig.canvas.height * chickenAssets.rig.displayScale;
    this.aura = scene.add.circle(0, -height * 0.45, height * 0.6).setStrokeStyle(3, 0x4fc3f7, 0.9).setVisible(false);
    this.container = scene.add.container(0, 0, [this.rig.container, this.aura]).setDepth(5);
    this.label = name
      ? scene.add.text(0, 0, name, { fontFamily: 'sans-serif', fontSize: '12px', color: '#1b1b1b', backgroundColor: '#ffffffaa', padding: { x: 3, y: 1 } }).setOrigin(0.5, 1).setDepth(6)
      : null;
  }

  /** Look and visible equipment; can be changed live (editor preview). */
  setLook(look: ChickenLook): void {
    this.rig.setAppearance(rigAppearance(look, this.fallbackColor));
  }

  update(pose: ChickenPose, frameSeconds: number): void {
    if (!this.wasGrounded && pose.grounded && !pose.dead) {
      this.squash = 0.6;
      dust(this.scene, pose.feetX, pose.feetY, 6);
    } else if (this.wasGrounded && !pose.grounded && pose.vy < 0) {
      dust(this.scene, pose.feetX, pose.feetY, 4);
    }
    this.wasGrounded = pose.grounded;

    const moving = pose.grounded && Math.abs(pose.vx) > 5;
    let anim = 'idle';
    if (pose.celebrating) anim = 'celebrate';
    else if (pose.knockback || pose.dead) anim = 'hit';
    else if (!pose.grounded) anim = pose.gliding && this.rig.assets.animations.animations.glide ? 'glide' : pose.vy < 0 ? 'jump' : 'fall';
    else if (moving) anim = 'run';
    this.rig.play(anim, anim === 'hit' && !this.wasKnocked);
    this.wasKnocked = anim === 'hit';
    this.rig.speed = anim === 'run' && this.rig.animation?.speedFromVelocity ? Phaser.Math.Clamp(Math.abs(pose.vx) / this.speedRef, 0.6, 2) : 1;
    this.rig.update(frameSeconds);

    this.squash *= Math.pow(0.0005, frameSeconds);
    const squashY = 1 - 0.2 * this.squash;
    this.container.setPosition(pose.feetX, pose.feetY);
    this.container.setScale(pose.facing * (2 - squashY), squashY);
    this.container.setAlpha(pose.dead || pose.faded ? 0.4 : 1);
    this.aura.setVisible(Boolean(pose.bubble || pose.shield)).setStrokeStyle(3, pose.bubble ? 0x4fc3f7 : 0xffd54f, 0.9);
    const height = chickenAssets.rig.canvas.height * chickenAssets.rig.displayScale;
    this.label?.setPosition(pose.feetX, pose.feetY - height * 0.95).setAlpha(pose.faded ? 0.5 : 1);
  }

  /** Wing flap attack: a quick extra wing swing on top of the current animation. */
  flapAttack(): void {
    const wing = this.rig.layers.find((l) => l.key === 'part:wingFront');
    if (wing) this.scene.tweens.add({ targets: wing.def, rotation: -80, duration: 90, yoyo: true, onComplete: () => (wing.def.rotation = 0) });
  }

  destroy(): void {
    this.container.destroy();
    this.label?.destroy();
  }
}
