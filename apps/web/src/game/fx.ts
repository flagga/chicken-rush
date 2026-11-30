import Phaser from 'phaser';
import { outlined } from './view';

/**
 * Effect and UI art (delivered PNGs at 2×, ASSET_SPEC §6.5/6.6) and the particle bursts built from it. All effects are
 * fire-and-forget: they clean themselves up.
 */
const FX = ['banana_peel', 'bubble', 'dust', 'egg', 'egg_splat', 'explosion', 'feather', 'freeze', 'nitro_flame', 'parachute', 'rope', 'shield', 'sparkle', 'speedlines', 'star'];
const UI = ['coin', 'countdown_1', 'countdown_2', 'countdown_3', 'countdown_go', 'panel', 'place_badge', 'stamina_fill', 'stamina_frame'];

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
  for (const n of FX) load(fxKey(n), `/art/fx/fx_${n}.png`);
  for (const n of UI) load(uiKey(n), `/art/ui/ui_${n}.png`);
  for (const id of itemIds) load(iconKey(id), `/art/icons/icon_${id}.png`);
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

/** A single small puff (sprint trail, panting). */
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

/** Cartoon explosion (cluck bomb): flash of the explosion art plus feathers; `shake` for the camera when close. */
export function explosion(scene: Phaser.Scene, x: number, y: number, shake: boolean): void {
  if (ready(scene, 'explosion')) {
    const img = scene.add.image(x, y, fxKey('explosion')).setDepth(DEPTH + 1).setScale(ART * 0.2);
    scene.tweens.chain({ targets: img, tweens: [{ scale: ART * 1.1, duration: 120, ease: 'Back.Out' }, { alpha: 0, scale: ART * 1.3, duration: 350 }], onComplete: () => img.destroy() });
  }
  feathers(scene, x, y, 10);
  if (shake) scene.cameras.main.shake(160, 0.006);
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
