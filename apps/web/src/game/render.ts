import Phaser from 'phaser';
import type { GameConfig } from '@chicken-rush/protocol';
import { colorHex, type Appearance } from './appearance';
import { ART, dust, feathers, fxKey, puff, shards, sparkles, splat } from './fx';
import { ChickenRig, type RigAppearance } from './rig/ChickenRig';
import { chickenAssets } from './rig/chicken-assets';
import { outlined, shake, viewRect } from './view';
import { sfx, sfxAt, type Sfx } from '../audio';

const CHICKEN_PALETTE = [0xfafafa, 0xffe082, 0xffab91, 0xb39ddb, 0x90caf9, 0xa5d6a7, 0xf48fb1, 0xbcaaa4, 0xffcc80, 0x80deea];

export function chickenColor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CHICKEN_PALETTE[h % CHICKEN_PALETTE.length]!;
}

/** What a chicken looks like this frame; feet position (bottom centre) in world px. */
export interface ChickenPose {
  feetX: number;
  feetY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  gliding: boolean;
  dead: boolean;
  /** Disconnected: shown see-through. */
  faded?: boolean;
  shield?: boolean;
  /** Cannot be hit right now (after a knockback or a respawn): blinks. */
  protected?: boolean;
  knockback?: boolean;
  nitro?: boolean;
  /** Frozen by a shock freezer. */
  slowed?: boolean;
  /** Finished the race: plays the celebration. */
  celebrating?: boolean;
}

export interface ChickenLook {
  config: GameConfig;
  appearance: Appearance;
}

/** Rig appearance from the game's look: colour id → hex for the feather masks. */
export function rigAppearance(look: ChickenLook | undefined, fallbackColor: number): RigAppearance {
  if (!look) return { color: fallbackColor, hair: 'comb', items: [] };
  const { config, appearance: a } = look;
  return { color: colorHex(config, a.color), hair: a.hair, items: a.equipment };
}

const HEIGHT = chickenAssets.rig.canvas.height * chickenAssets.rig.displayScale;
/** Collider (game-config physics.collider): the flap's reach starts at the front of the body. */
const BODY_HALF = 14;
const COLLIDER_H = 36;

/**
 * A chicken in the world: the modular PNG rig (ChickenRig) plus everything that gives feedback around it — dust,
 * squash and stretch, item overlays (shield bubble, ice, nitro flame), speed lines, dizzy stars, death
 * feathers and the respawn pop. Chooses the animation from the simulation state; the collider is never affected.
 */
export class ChickenView {
  readonly container: Phaser.GameObjects.Container;
  readonly rig: ChickenRig;
  private readonly label: Phaser.GameObjects.Text | null;
  private readonly fallbackColor: number;
  private readonly local: boolean;
  private readonly overlay: Record<'shield' | 'freeze' | 'flame' | 'lines', Phaser.GameObjects.Image | null>;
  private readonly starRing: Phaser.GameObjects.Container;
  private squash = 0;
  private stretch = 0;
  private pop = 1;
  private wasGrounded = true;
  private wasKnocked = false;
  private wasDead = false;
  private wasSlowed = false;
  private wasShielded = false;
  private prevVy = 0;
  /** Seconds since leaving the ground: a jump within coyote time is a normal jump, not an air jump. */
  private airTime = 0;
  /** Fastest fall since leaving the ground: sets how hard the landing is. */
  private fallSpeed = 0;
  private trailTimer = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    color: number,
    private readonly speedRef: number,
    name?: string,
    look?: ChickenLook,
    opts: { local?: boolean } = {},
  ) {
    this.fallbackColor = color;
    this.local = opts.local ?? false;
    this.rig = new ChickenRig(scene, chickenAssets);
    this.rig.setAppearance(rigAppearance(look, color));
    const img = (name: string, x: number, y: number, scale = ART) => (scene.textures.exists(fxKey(name)) ? scene.add.image(x, y, fxKey(name)).setScale(scale).setVisible(false) : null);
    this.overlay = {
      lines: img('speedlines', -34, -HEIGHT * 0.45),
      flame: img('nitro_flame', -30, -HEIGHT * 0.3),
      // Defense is blue and round everywhere: the shield shows as the bubble.
      shield: img('bubble', 0, -HEIGHT * 0.45, ART * 0.95),
      freeze: img('freeze', 0, -HEIGHT * 0.45, ART * 0.8),
    };
    this.overlay.flame?.setOrigin(1, 0.5).setPosition(-8, -HEIGHT * 0.3);
    this.overlay.lines?.setOrigin(1, 0.5).setPosition(-10, -HEIGHT * 0.45);
    this.starRing = scene.add.container(0, -HEIGHT * 1.02).setVisible(false);
    const ringStars = scene.textures.exists(fxKey('star')) ? [0, 1, 2].map(() => scene.add.image(0, 0, fxKey('star')).setScale(ART * 0.5)) : [];
    this.starRing.add(ringStars);
    const behind = [this.overlay.lines, this.overlay.flame].filter((o): o is Phaser.GameObjects.Image => !!o);
    const front = [this.overlay.shield, this.overlay.freeze].filter((o): o is Phaser.GameObjects.Image => !!o);
    this.container = scene.add.container(0, 0, [...behind, this.rig.container, ...front, this.starRing]).setDepth(5);
    this.label = name ? scene.add.text(0, 0, name, outlined(11, { color: this.local ? '#ffd54f' : '#ffffff', strokeThickness: 3 })).setOrigin(0.5, 1).setDepth(6) : null;
  }

  /** Look and visible equipment; can be changed live (editor preview). */
  setLook(look: ChickenLook): void {
    this.rig.setAppearance(rigAppearance(look, this.fallbackColor));
  }

  /** Own chicken at full volume, others quieter with distance to the camera centre. */
  private play(name: Sfx, volume = 1): void {
    if (this.local) return sfx(name, { volume, vary: true });
    const v = viewRect(this.scene.cameras.main);
    sfxAt(name, Math.hypot(this.container.x - v.cx, this.container.y - v.cy), { volume: volume * 0.7, vary: true });
  }

  private get rocket(): boolean {
    return this.rig.currentAppearance.items.includes('rocket_tail');
  }

  update(pose: ChickenPose, frameSeconds: number): void {
    const { feetX: x, feetY: y } = pose;
    if (!pose.grounded) this.fallSpeed = Math.max(this.fallSpeed, pose.vy);
    this.airTime = pose.grounded ? 0 : this.airTime + frameSeconds;

    // Landing: dust and squash scaled by how fast the chicken came down; a hard landing shakes the own camera.
    if (!this.wasGrounded && pose.grounded && !pose.dead) {
      const strength = Phaser.Math.Clamp((this.fallSpeed - 250) / 700, 0, 1);
      this.squash = 0.35 + 0.65 * strength;
      dust(this.scene, x, y, 0.2 + strength * 0.8);
      if (strength > 0.75) this.play('land_hard', 0.8);
      else this.play('land', 0.25 + 0.5 * strength);
      if (this.local && strength > 0.75) shake(this.scene, 80, 0.0025);
      this.fallSpeed = 0;
    } else if (this.wasGrounded && !pose.grounded && pose.vy < 0) {
      dust(this.scene, x, y, 0.1);
      this.play('jump', 0.5);
      this.stretch = 1;
      this.fallSpeed = 0;
    } else if (!pose.grounded && !pose.dead && pose.vy < this.prevVy - 250 && pose.vy < 0 && this.airTime < 0.15) {
      // Jumped just after leaving an edge (coyote time): a normal jump.
      dust(this.scene, x, y, 0.1);
      this.play('jump', 0.5);
      this.stretch = 1;
      this.fallSpeed = 0;
    } else if (!pose.grounded && !pose.dead && pose.vy < this.prevVy - 250 && pose.vy < 0) {
      // A jump in mid-air: rocket tail thrust or an angel feather.
      this.stretch = 1;
      this.play(this.rocket ? 'airjump_rocket' : 'airjump_feather', 0.7);
      if (this.rocket) {
        dust(this.scene, x, y + 4, 0.5);
        this.overlay.flame?.setVisible(true).setAngle(-90).setPosition(0, 0);
        this.scene.time.delayedCall(160, () => this.overlay.flame?.setAngle(0).setPosition(-8, -HEIGHT * 0.3));
      } else feathers(this.scene, x, y - 10, 5);
      this.fallSpeed = 0;
    }
    this.wasGrounded = pose.grounded;
    this.prevVy = pose.vy;

    // Death: feathers fly, a splat stays; respawn pops the chicken back in with sparkles.
    if (pose.dead && !this.wasDead) {
      feathers(this.scene, x, y - HEIGHT * 0.5, 14, this.fallbackColor);
      splat(this.scene, x, y);
      this.play(Math.random() < 0.5 ? 'squawk_1' : 'squawk_2');
      this.play('egg_splat', 0.6);
      if (this.local) shake(this.scene, 120, 0.005);
    } else if (!pose.dead && this.wasDead) {
      this.pop = 0;
      sparkles(this.scene, x, y - HEIGHT * 0.5, 10);
      this.play('respawn', 0.7);
    }
    this.wasDead = pose.dead;
    if (pose.slowed && !this.wasSlowed) {
      shards(this.scene, x, y - HEIGHT * 0.5);
      this.play('freeze', 0.8);
    }
    this.wasSlowed = !!pose.slowed;

    const moving = pose.grounded && Math.abs(pose.vx) > 5;
    let anim = 'idle';
    if (pose.celebrating) anim = 'celebrate';
    else if (pose.knockback || pose.dead) anim = 'hit';
    else if (!pose.grounded) anim = pose.gliding && this.rig.assets.animations.animations.glide ? 'glide' : pose.vy < 0 ? 'jump' : 'fall';
    else if (moving) anim = 'run';
    this.rig.play(anim, anim === 'hit' && !this.wasKnocked);
    if (anim === 'hit' && !this.wasKnocked && !pose.dead) this.dizzy();
    this.wasKnocked = anim === 'hit';
    this.rig.speed = anim === 'run' && this.rig.animation?.speedFromVelocity ? Phaser.Math.Clamp(Math.abs(pose.vx) / this.speedRef, 0.6, 2) : 1;
    this.rig.update(frameSeconds);

    // Nitro: a dust trail behind the chicken.
    this.trailTimer -= frameSeconds;
    if (pose.nitro && pose.grounded && moving && this.trailTimer <= 0) {
      puff(this.scene, x - pose.facing * 10, y - 2, -pose.facing);
      this.trailTimer = 0.1;
    }

    // Overlays (inside the container, so they turn with the chicken).
    // Speed lines whenever the chicken runs clearly faster than its normal speed (nitro, ice boost).
    const boosted = !!pose.nitro || (pose.grounded && Math.abs(pose.vx) > this.speedRef * 1.15);
    this.overlay.lines?.setVisible(!pose.dead && boosted).setAlpha(pose.nitro ? 0.8 : 0.55);
    if (this.overlay.flame && this.overlay.flame.angle === 0) this.overlay.flame.setVisible(!!pose.nitro && !pose.dead).setScale(ART * Phaser.Math.FloatBetween(0.85, 1.1), ART);
    this.overlay.shield?.setVisible(!!pose.shield).setScale(ART * (0.95 + 0.03 * Math.sin(this.scene.time.now / 190)));
    // The shield pops when it is used up or runs out.
    if (this.wasShielded && !pose.shield && !pose.dead) {
      sparkles(this.scene, x, y - HEIGHT * 0.45, 10, 160);
      this.play('bubble_pop', 0.8);
    }
    this.wasShielded = !!pose.shield;
    this.overlay.freeze?.setVisible(!!pose.slowed).setAlpha(0.85);

    this.squash *= Math.pow(0.0005, frameSeconds);
    this.stretch *= Math.pow(0.0004, frameSeconds);
    this.pop = Math.min(1, this.pop + frameSeconds * 5);
    const popScale = this.pop < 1 ? Phaser.Math.Easing.Back.Out(this.pop) : 1;
    const sy = (1 - 0.22 * this.squash + 0.12 * this.stretch) * popScale;
    const sx = (2 - (1 - 0.22 * this.squash + 0.12 * this.stretch)) * popScale;
    this.container.setPosition(x, y);
    this.container.setScale(pose.facing * sx, sy);
    // Protection blinks (8 Hz) so everyone sees this chicken cannot be hit right now.
    const blink = pose.protected && Math.floor(this.scene.time.now / 62) % 2 === 0;
    this.container.setAlpha(pose.dead ? 0 : pose.faded ? 0.4 : blink ? 0.45 : 1);
    // Stars orbit on a flat ellipse around the head.
    this.starRing.list.forEach((s, i) => {
      const a = this.scene.time.now / 160 + (i * Math.PI * 2) / 3;
      (s as Phaser.GameObjects.Image).setPosition(Math.cos(a) * 16, Math.sin(a) * 5);
    });
    // The name moves up while the dizzy stars circle, so they do not cover it.
    this.label?.setPosition(x, y - HEIGHT * (this.starRing.visible ? 1.2 : 0.98)).setAlpha(pose.faded || pose.dead ? 0.4 : 1);
  }

  /** Stars circling the head for a moment (after a hit). */
  private dizzy(): void {
    this.starRing.setVisible(true);
    this.scene.time.delayedCall(900, () => this.starRing.setVisible(false));
  }

  /** Hit by an opponent's item: a quick blink and a few feathers on top of the knockback animation. */
  hit(): void {
    const { x, y } = this.container;
    feathers(this.scene, x, y - HEIGHT * 0.5, 6, this.fallbackColor);
    this.play('hit');
    this.play(Math.random() < 0.5 ? 'squawk_1' : 'squawk_2', 0.7);
    this.scene.tweens.add({ targets: this.rig.container, alpha: 0.25, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.rig.container.setAlpha(1) });
    if (this.local) shake(this.scene, 120, 0.004);
  }

  /** Feet position (bottom centre) of the last update, for effects placed at the chicken. */
  get feet(): { x: number; y: number } {
    return { x: this.container.x, y: this.container.y };
  }

  /**
   * Wing flap attack (F): the tail feathers flick and a gust sweeps out exactly as far as the flap reaches (`range` px in
   * front of the body, from the simulation), so players see what it can hit.
   */
  flapAttack(range: number): void {
    const tail = this.rig.layers.find((l) => l.key === 'part:tail');
    if (tail) this.scene.tweens.add({ targets: tail.def, rotation: 40, duration: 90, yoyo: true, onComplete: () => (tail.def.rotation = 0) });
    const dir = Math.sign(this.container.scaleX) || 1;
    // Same box as the hit test in game-core: from the body front, collider height + 16 px, centred on the collider.
    const front = this.container.x + dir * BODY_HALF;
    const midY = this.container.y - COLLIDER_H / 2;
    const h = COLLIDER_H + 16;
    // Gust: a fan of wind from the body to the edge of the reach, its front edge an arc at exactly `range`.
    const g = this.scene.add.graphics().setDepth(6).setPosition(front, midY);
    // Warm fill with a dark edge, so it reads on light and dark worlds alike.
    g.fillStyle(0xfff3c4, 0.5).fillTriangle(0, -h * 0.25, range, -h / 2, range, h / 2).fillTriangle(0, -h * 0.25, 0, h * 0.25, range, h / 2);
    // The arc's outer edge is exactly at `range` (stroke inside).
    g.lineStyle(5, 0x3b2352, 0.55).beginPath().arc(range - h / 2 - 3, 0, h / 2, -Math.PI / 3, Math.PI / 3).strokePath();
    g.lineStyle(3, 0xffffff, 0.95).beginPath().arc(range - h / 2 - 3, 0, h / 2, -Math.PI / 3, Math.PI / 3).strokePath();
    for (const dy of [-0.3, 0, 0.3]) g.lineStyle(2, 0xffffff, 0.85).lineBetween(range * 0.2, dy * h, range * 0.75, dy * h * 1.4);
    g.setScale(dir * 0.25, 0.7);
    this.scene.tweens.add({ targets: g, scaleX: dir, scaleY: 1, duration: 110, ease: 'Quad.Out' });
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 200, duration: 220, onComplete: () => g.destroy() });
    puff(this.scene, front + dir * range, midY, dir);
    this.play('flap', 0.6);
  }

  destroy(): void {
    this.container.destroy();
    this.label?.destroy();
  }
}
