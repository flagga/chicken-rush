import Phaser from 'phaser';
import type { GameConfig } from '@chicken-rush/protocol';
import { colorHex, type Appearance } from './appearance';
import { airRing, ART, dust, feathers, fxKey, impact, playStrip, poof, puff, shards, sparkles, splash, splat, uiKey } from './fx';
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
  /** The Golden Chicken (first into the Golden Nest): gold, crown, sparkles. */
  golden?: boolean;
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
/** Top of the head in rig canvas px (the hair attachment point, assets/chicken/rig.json). */
const CROWN_ANCHOR = { x: 300, y: 150 };
const COLLIDER_H = 36;
/** Scene data key under which the level view offers its water lookup. */
export const WATER_LOOKUP = 'level:waterAt';
/** Scene data key: is there a trampoline at the feet (x, y)? Springs it when asked with `spring`. */
export const TRAMPOLINE_LOOKUP = 'level:trampolineAt';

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
  /** Yellow arrow over the own chicken while others are around (set by the scene). */
  private readonly arrow: Phaser.GameObjects.Image | null;
  /** Crown of the Golden Chicken, on the head's hair attachment point. */
  private readonly crown: Phaser.GameObjects.Image | null;
  private sparkleTimer = 0;
  /** Drawing size relative to the race (story pictures draw chickens larger); moves the name and the arrow along. */
  size = 1;
  /** Hitstop: until this time the chicken stays where it was hit (pure feedback, the simulation goes on). */
  private holdUntil = 0;
  private held: { x: number; y: number } | null = null;
  /** Tells a fall into water (splash) from other deaths; the level view registers the lookup in the scene's data. */
  private isWater(x: number, y: number): boolean {
    const lookup = this.scene.data.get(WATER_LOOKUP) as ((x: number, y: number) => boolean) | undefined;
    return lookup?.(x, y) ?? false;
  }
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
    this.crown = scene.textures.exists(uiKey('crown')) ? scene.add.image(0, 0, uiKey('crown')).setScale(ART).setOrigin(0.5, 0.85).setVisible(false) : null;
    this.container = scene.add.container(0, 0, [...behind, this.rig.container, ...(this.crown ? [this.crown] : []), ...front, this.starRing]).setDepth(5);
    this.label = name ? scene.add.text(0, 0, name, outlined(11, { color: this.local ? '#ffd54f' : '#ffffff', strokeThickness: 3 })).setOrigin(0.5, 1).setDepth(6) : null;
    this.arrow = this.local && scene.textures.exists(uiKey('you_arrow')) ? scene.add.image(0, 0, uiKey('you_arrow')).setScale(ART).setOrigin(0.5, 1).setDepth(6).setVisible(false) : null;
  }

  /** Look and visible equipment; can be changed live (editor preview). */
  setLook(look: ChickenLook): void {
    this.rig.setAppearance(rigAppearance(look, this.fallbackColor));
  }

  /** Own chicken at full volume, others quieter with distance to the camera centre. */
  private play(name: Sfx, volume = 1, rate = 1): void {
    if (this.local) return sfx(name, { volume, vary: true, rate });
    const v = viewRect(this.scene.cameras.main);
    sfxAt(name, Math.hypot(this.container.x - v.cx, this.container.y - v.cy), { volume: volume * 0.7, vary: true, rate });
  }

  /** The trampoline under the feet, if the chicken was just thrown off one (the level view offers the lookup). */
  private trampolineAt(x: number, y: number): boolean {
    const lookup = this.scene.data.get(TRAMPOLINE_LOOKUP) as ((x: number, y: number) => boolean) | undefined;
    return lookup?.(x, y) ?? false;
  }

  private get rocket(): boolean {
    return this.rig.currentAppearance.items.includes('rocket_tail');
  }

  /** Show the "this is you" arrow (the scene turns it on when other chickens are near). */
  showArrow(on: boolean): void {
    this.arrow?.setVisible(on);
  }

  update(pose: ChickenPose, frameSeconds: number): void {
    // Hitstop: hold the pose for a few frames after a hit, then catch up with the simulation.
    if (this.scene.time.now < this.holdUntil && this.held) {
      this.container.setPosition(this.held.x, this.held.y);
      return;
    }
    this.held = null;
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
    } else if (!pose.grounded && !pose.dead && this.prevVy >= 0 && pose.vy < -300 && this.trampolineAt(x, y)) {
      // Thrown off a trampoline: a low "boing", a happy cluck, the trampoline springs (level view).
      this.stretch = 1.6;
      this.play('jump', 0.9, 0.55);
      this.scene.time.delayedCall(90, () => this.play('bok_happy', 0.35, 1.3));
      airRing(this.scene, x, y + 2);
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
      airRing(this.scene, x, y + 2);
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
      if (this.isWater(x, y)) splash(this.scene, x, y);
      else {
        splat(this.scene, x, y);
        poof(this.scene, x, y);
      }
      this.play(Math.random() < 0.5 ? 'squawk_1' : 'squawk_2');
      this.play('egg_splat', 0.6);
      if (this.local) shake(this.scene, 120, 0.005);
    } else if (!pose.dead && this.wasDead) {
      this.pop = 0;
      sparkles(this.scene, x, y - HEIGHT * 0.5, 10);
      poof(this.scene, x, y);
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
    this.updateGolden(!!pose.golden && !pose.dead, x, y, frameSeconds);
    // Stars orbit on a flat ellipse around the head.
    this.starRing.list.forEach((s, i) => {
      const a = this.scene.time.now / 160 + (i * Math.PI * 2) / 3;
      (s as Phaser.GameObjects.Image).setPosition(Math.cos(a) * 16, Math.sin(a) * 5);
    });
    // The name moves up while the dizzy stars circle, so they do not cover it.
    const labelY = y - HEIGHT * this.size * (this.starRing.visible ? 1.2 : 0.98);
    this.label?.setPosition(x, labelY).setScale(this.size > 1 ? this.size * 0.6 : 1).setAlpha(pose.faded || pose.dead ? 0.4 : 1);
    // The arrow bobs a little above the name.
    this.arrow?.setPosition(x, labelY - 14 * this.size - 3 * Math.sin(this.scene.time.now / 160)).setScale(ART * Math.max(1, this.size * 0.6)).setAlpha(pose.dead ? 0 : 1);
  }

  /** Gold tint, the crown riding on the head (follows the animation) and a sparkle now and then. */
  private updateGolden(on: boolean, x: number, y: number, dt: number): void {
    this.rig.golden = on;
    if (!this.crown) return;
    this.crown.setVisible(on);
    if (!on) return;
    const head = this.rig.anchorWorld('head', CROWN_ANCHOR);
    const s = this.rig.container.scaleX;
    this.crown.setPosition(this.rig.container.x + head.x * s, this.rig.container.y + head.y * s - 2);
    this.sparkleTimer -= dt;
    if (this.sparkleTimer <= 0) {
      this.sparkleTimer = 0.25;
      sparkles(this.scene, x + Phaser.Math.Between(-16, 16), y - HEIGHT * Phaser.Math.FloatBetween(0.2, 0.9), 1, 30);
    }
  }

  /** Stars circling the head for a moment (after a hit). */
  private dizzy(): void {
    this.starRing.setVisible(true);
    this.scene.time.delayedCall(900, () => this.starRing.setVisible(false));
  }

  /**
   * Hit by an opponent: the chicken freezes for a moment (hitstop) and flashes white, an impact star shows where the
   * hit landed, feathers fly, the gackern follows a beat after the hit sound.
   */
  hit(from?: { x: number; y: number }): void {
    const { x, y } = this.container;
    this.hold(90);
    this.rig.flash(true);
    this.scene.time.delayedCall(80, () => this.rig.flash(false));
    const ix = from ? x + Math.sign(from.x - x) * 12 : x;
    impact(this.scene, ix, y - HEIGHT * 0.5, 0xff7a1a);
    feathers(this.scene, x, y - HEIGHT * 0.5, 6, this.fallbackColor);
    this.play('hit');
    this.scene.time.delayedCall(60, () => this.play(Math.random() < 0.5 ? 'squawk_1' : 'squawk_2', 0.7));
    if (this.local) shake(this.scene, 120, 0.004);
  }

  /** Freeze the view where it is for `ms` (hitstop; also the attacker for a shorter moment). */
  hold(ms: number): void {
    this.holdUntil = this.scene.time.now + ms;
    this.held = { x: this.container.x, y: this.container.y };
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
    // Gust art stretched from the body front to exactly the reach (its front edge is the right border of the art).
    const gust = playStrip(this.scene, 'gust_3f', front, midY, { depth: 6 });
    if (gust) gust.setOrigin(0, 0.5).setDisplaySize(range, h).setFlipX(dir < 0).setX(dir < 0 ? front - range : front);
    puff(this.scene, front + dir * range, midY, dir);
    this.play('flap', 0.6);
  }

  destroy(): void {
    this.container.destroy();
    this.label?.destroy();
    this.arrow?.destroy();
  }
}
