import Phaser from 'phaser';
import { outlined } from './view';

/**
 * Effect and UI art (delivered PNGs at 2×, ASSET_SPEC §6.5/6.6) and the particle bursts built from it. All effects are
 * fire-and-forget: they clean themselves up.
 */
const FX = ['bubble', 'dust', 'egg', 'egg_splat', 'feather', 'freeze', 'nitro_flame', 'sparkle', 'speedlines', 'star'];
const UI = [
  'coin', 'countdown_1', 'countdown_2', 'countdown_3', 'countdown_go', 'panel', 'place_badge',
  'crown', 'slot_attack', 'slot_defense', 'slot_utility', 'slot_flap', 'you_arrow', 'progress_bar', 'progress_pin', 'progress_flag', 'finish_ribbon', 'key_cap', 'key_wide',
];
/** Animated effects: sprite strips (frame size in PNG px, frames per second). */
const STRIPS: Record<string, { w: number; h: number; fps: number }> = {
  impact_4f: { w: 128, h: 128, fps: 20 },
  poof_6f: { w: 192, h: 192, fps: 18 },
  gust_3f: { w: 256, h: 128, fps: 20 },
  splash_4f: { w: 128, h: 128, fps: 14 },
  confetti_4f: { w: 32, h: 24, fps: 10 },
};
const SINGLE_FX = ['airjump_ring'];

export const fxKey = (name: string) => `fx:${name}`;
export const uiKey = (name: string) => `ui:${name}`;
export const iconKey = (itemId: string) => `icon:${itemId}`;
/** Art is delivered at twice the display size. */
export const ART = 0.5;
const DEPTH = 6;
const CONFETTI = [0xffd54f, 0xff7043, 0x4fc3f7, 0x81c784, 0xba68c8, 0xffffff];

/** Queue effect, UI and item-icon art. Call from `preload()`. */
export function preloadFx(scene: Phaser.Scene, itemIds: string[] = []): void {
  const load = (key: string, url: string) => !scene.textures.exists(key) && scene.load.image(key, url);
  for (const n of [...FX, ...SINGLE_FX]) load(fxKey(n), `/art/fx/fx_${n}.png`);
  for (const [n, f] of Object.entries(STRIPS)) {
    if (!scene.textures.exists(fxKey(n))) scene.load.spritesheet(fxKey(n), `/art/fx/fx_${n}.png`, { frameWidth: f.w, frameHeight: f.h });
  }
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    for (const [n, f] of Object.entries(STRIPS)) {
      if (scene.textures.exists(fxKey(n)) && !scene.anims.exists(fxKey(n))) scene.anims.create({ key: fxKey(n), frames: scene.anims.generateFrameNumbers(fxKey(n)), frameRate: f.fps });
    }
  });
  for (const n of UI) load(uiKey(n), `/art/ui/ui_${n}.png`);
  for (const id of [...itemIds, 'power_flap']) load(iconKey(id), `/art/icons/icon_${id}.png`);
}

const ready = (scene: Phaser.Scene, name: string) => scene.textures.exists(fxKey(name));

/** One-shot particle burst; the emitter removes itself after its longest particle. */
function burst(scene: Phaser.Scene, name: string, x: number, y: number, count: number, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = DEPTH): void {
  if (!ready(scene, name) || count <= 0) return;
  const emitter = scene.add.particles(x, y, fxKey(name), { emitting: false, ...config }).setDepth(depth);
  emitter.explode(count);
  const life = config.lifespan;
  const max = typeof life === 'number' ? life : typeof life === 'object' && life && 'max' in life ? Number(life.max) : 1000;
  scene.time.delayedCall(max + 100, () => emitter.destroy());
}

/** Dust kicked up at the feet; `strength` 0…1 (e.g. from the landing speed). */
export function dust(scene: Phaser.Scene, x: number, y: number, strength = 0.3): void {
  const s = Phaser.Math.Clamp(strength, 0, 1);
  burst(scene, 'dust', x, y - 4, Math.round(3 + 6 * s), {
    speed: { min: 30 + 60 * s, max: 80 + 140 * s },
    angle: { min: 195, max: 345 },
    scale: { start: ART * (0.3 + 0.3 * s), end: ART * (0.55 + 0.45 * s) },
    alpha: { start: 0.9, end: 0 },
    lifespan: { min: 260, max: 420 },
    gravityY: -30,
    rotate: { min: -30, max: 30 },
  });
}

/** A single small puff (nitro trail, flap gust). */
export function puff(scene: Phaser.Scene, x: number, y: number, dir = 0): void {
  burst(scene, 'dust', x, y, 1, { speedX: { min: -40 + dir * 30, max: -10 + dir * 30 }, speedY: { min: -30, max: -10 }, scale: { start: ART * 0.25, end: ART * 0.5 }, alpha: { start: 0.7, end: 0 }, lifespan: 350 });
}

/** Feathers flying off a chicken (hit, death, angel-feather jump); optionally tinted in the chicken's colour. */
export function feathers(scene: Phaser.Scene, x: number, y: number, count: number, tint = 0xffffff): void {
  burst(scene, 'feather', x, y, count, {
    speed: { min: 80, max: 230 },
    angle: { min: 200, max: 340 },
    gravityY: 280,
    scale: { start: ART * 0.7, end: ART * 0.45 },
    rotate: { start: 0, end: 540 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 650, max: 1000 },
    tint,
  });
}

/** Ring of sparkles (respawn, checkpoint, item pick). */
export function sparkles(scene: Phaser.Scene, x: number, y: number, count = 10, speed = 140): void {
  burst(scene, 'sparkle', x, y, count, { speed: { min: speed * 0.6, max: speed }, angle: { min: 0, max: 360 }, scale: { start: ART * 0.9, end: 0 }, lifespan: { min: 350, max: 550 } });
}

/** Stars shooting up (checkpoint, finish). */
export function stars(scene: Phaser.Scene, x: number, y: number, count = 4): void {
  burst(scene, 'star', x, y, count, { speed: { min: 90, max: 180 }, angle: { min: 240, max: 300 }, gravityY: 200, scale: { start: ART * 0.9, end: ART * 0.3 }, rotate: { start: 0, end: 360 }, alpha: { start: 1, end: 0 }, lifespan: 700 });
}

/** Confetti for the finish: stars, sparkles and coloured feathers raining down. */
export function confetti(scene: Phaser.Scene, x: number, y: number): void {
  for (const [name, n] of [['star', 14], ['sparkle', 14], ['feather', 16]] as const) {
    burst(scene, name, x, y, n, {
      speed: { min: 180, max: 420 },
      angle: { min: 230, max: 310 },
      gravityY: 420,
      scale: { start: ART * 0.7, end: ART * 0.4 },
      rotate: { start: 0, end: 720 },
      alpha: { start: 1, end: 0.2 },
      lifespan: { min: 1200, max: 1800 },
      tint: CONFETTI,
    }, 8);
  }
}

/** Egg splat on the ground where an egg hit or a chicken became scrambled egg. */
export function splat(scene: Phaser.Scene, x: number, y: number): void {
  if (!ready(scene, 'egg_splat')) return;
  const img = scene.add.image(x, y, fxKey('egg_splat')).setOrigin(0.5, 1).setDepth(4).setScale(ART * 0.4);
  scene.tweens.chain({ targets: img, tweens: [{ scale: ART, duration: 100, ease: 'Back.Out' }, { alpha: 0, delay: 600, duration: 400 }], onComplete: () => img.destroy() });
}

/** Ice shards when a chicken is frozen or a block happens. */
export function shards(scene: Phaser.Scene, x: number, y: number): void {
  burst(scene, 'sparkle', x, y, 12, { speed: { min: 100, max: 220 }, angle: { min: 0, max: 360 }, scale: { start: ART, end: 0 }, lifespan: 450, tint: [0xb3e5fc, 0xffffff, 0x81d4fa] });
}

/** Short text floating up from a world position (e.g. "Checkpoint!"). */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#ffffff'): void {
  const t = scene.add.text(x, y, text, outlined(16, { color })).setOrigin(0.5, 1).setDepth(9).setScale(0.6);
  scene.tweens.chain({ targets: t, tweens: [{ scale: 1, duration: 160, ease: 'Back.Out' }, { y: y - 46, alpha: 0, duration: 700, delay: 250 }], onComplete: () => t.destroy() });
}

/** Plays an animated strip once at a world position and removes it; returns the sprite for extra tweaks. */
export function playStrip(scene: Phaser.Scene, name: keyof typeof STRIPS, x: number, y: number, opts: { scale?: number; tint?: number; depth?: number; originY?: number } = {}): Phaser.GameObjects.Sprite | null {
  if (!scene.anims.exists(fxKey(name))) return null;
  const s = scene.add.sprite(x, y, fxKey(name)).setScale(ART * (opts.scale ?? 1)).setDepth(opts.depth ?? DEPTH + 1).setOrigin(0.5, opts.originY ?? 0.5);
  if (opts.tint !== undefined) s.setTint(opts.tint);
  s.play(fxKey(name)).once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => s.destroy());
  return s;
}

/** Impact star where a hit lands (tinted: orange = hit, blue = blocked). */
export function impact(scene: Phaser.Scene, x: number, y: number, tint: number): void {
  const s = playStrip(scene, 'impact_4f', x, y, { tint, depth: 8 });
  s?.setScale(ART * 0.8);
  if (s) scene.tweens.add({ targets: s, scale: ART * 1.25, duration: 200, ease: 'Quad.Out' });
}

/** Puff of smoke (death, reappearing at the checkpoint). */
export function poof(scene: Phaser.Scene, x: number, y: number): void {
  playStrip(scene, 'poof_6f', x, y, { originY: 0.75 });
}

/** Water splash where a chicken fell in. */
export function splash(scene: Phaser.Scene, x: number, y: number): void {
  playStrip(scene, 'splash_4f', x, y, { originY: 0.85, scale: 1.2 });
}

/** Ring of air under the feet (double jump, jump feather). */
export function airRing(scene: Phaser.Scene, x: number, y: number): void {
  if (!ready(scene, 'airjump_ring')) return;
  const img = scene.add.image(x, y, fxKey('airjump_ring')).setDepth(DEPTH).setScale(ART * 0.3);
  scene.tweens.add({ targets: img, scale: ART, alpha: 0, duration: 260, ease: 'Quad.Out', onComplete: () => img.destroy() });
}

/** Confetti over the whole screen (finish), in a screen-fixed layer at design coordinates. */
export function screenConfetti(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, width: number): void {
  if (!scene.textures.exists(fxKey('confetti_4f'))) return;
  const emitter = scene.add.particles(0, -20, fxKey('confetti_4f'), {
    emitting: false,
    x: { min: 0, max: width },
    frame: [0, 1, 2, 3],
    speedY: { min: 120, max: 260 },
    speedX: { min: -60, max: 60 },
    gravityY: 120,
    rotate: { start: 0, end: 540 },
    scale: { min: ART * 0.9, max: ART * 1.3 },
    lifespan: 2600,
    tint: CONFETTI,
  });
  layer.add(emitter);
  emitter.explode(70);
  scene.time.delayedCall(800, () => emitter.explode(40));
  scene.time.delayedCall(3600, () => emitter.destroy());
}
