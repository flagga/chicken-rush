import { reactive } from 'vue';

/**
 * Sound for the whole app (game scenes and pages): short effects through Web Audio (decoded once, many at a time,
 * volume by distance for other chickens) and one looping music track with cross-fades. Files come from
 * assets/audio (copied to /audio by scripts/assets/copy-audio.ts, credits in docs/CREDITS.md).
 * Browsers only allow sound after a user gesture: nothing plays before the first key press or click.
 */

import { MUSIC, SFX, type Music, type Sfx } from './audio-files';

export { MUSIC, SFX, type Music, type Sfx };

const KEY = 'chicken-rush:sound';
const SFX_VOLUME = 0.6;
const MUSIC_VOLUME = 0.28;
const FADE_MS = 1200;
/** World px beyond which another chicken's sounds are silent. */
const HEARING = 900;

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

/** Reactive so the mute button updates everywhere. */
export const sound = reactive({ on: stored() });

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let unlocked = false;

function context(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = SFX_VOLUME;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

function load(name: string): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    const c = context();
    p = c
      ? fetch(`/audio/sfx/${name}.m4a`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((data) => c.decodeAudioData(data))
          .catch(() => null)
      : Promise.resolve(null);
    buffers.set(name, p);
  }
  return p;
}

/** Decode the effects up front (called when a game scene starts), so the first jump is not silent. */
export function preloadSfx(): void {
  for (const name of SFX) void load(name);
}

/** Play an effect. `volume` 0…1, `rate` changes pitch and speed (a little variation keeps repeats lively). */
export function sfx(name: Sfx, opts: { volume?: number; rate?: number; vary?: boolean } = {}): void {
  if (!sound.on || !unlocked) return;
  const c = context();
  if (!c || !master) return;
  void load(name).then((buffer) => {
    if (!buffer || !master) return;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = (opts.rate ?? 1) * (opts.vary ? 0.92 + Math.random() * 0.16 : 1);
    const gain = c.createGain();
    gain.gain.value = opts.volume ?? 1;
    src.connect(gain).connect(master);
    src.start();
  });
}

/** An effect at a world position: full volume at the listener, fading out with distance (other chickens). */
export function sfxAt(name: Sfx, dist: number, opts: { volume?: number; vary?: boolean; rate?: number } = {}): void {
  const v = (opts.volume ?? 1) * Math.max(0, 1 - dist / HEARING);
  if (v > 0.03) sfx(name, { ...opts, volume: v });
}

/** Crossing the finish line: fanfare, the crowd cheering, a happy chicken. */
export function finishSound(): void {
  sfx('finish_fanfare', { volume: 0.8 });
  sfx('crowd_cheer', { volume: 0.6 });
  setTimeout(() => sfx('bok_happy', { volume: 0.8 }), 900);
}

/** A random cluck (cheerful chicken noise). */
export function cluck(volume = 0.8): void {
  sfx(`cluck_${1 + Math.floor(Math.random() * 4)}` as Sfx, { volume, vary: true });
}

/**
 * Where the "bok" sits in each cluck recording (seconds): every file has two short pulses, the first right at the
 * start and a second one near the end (measured from the files' loudness). A syllable plays exactly one pulse.
 */
const PULSES: Array<[name: string, offset: number]> = [
  ['cluck_1', 0], ['cluck_1', 0.37],
  ['cluck_2', 0], ['cluck_2', 0.28],
  ['cluck_3', 0], ['cluck_3', 0.32],
  ['cluck_4', 0], ['cluck_4', 0.33],
];
/** Syllable melody: a small random walk, so a sentence sounds like chatter rather than one repeated note. */
let melody = 1;

/**
 * One syllable of chicken speech (Oma Gertrude and the stall mates, docs/STORY.md): one "bok" pulse of a cluck,
 * pitched and shaped with a quick fade, so text read out syllable by syllable sounds like "blablabla" in chicken.
 * `pitch` 1 = Oma's voice (higher for younger chickens), `rise` lifts the end of a question.
 */
export function chirp(pitch = 1, volume = 0.75, rise = 0): void {
  if (!sound.on || !unlocked) return;
  const c = context();
  if (!c || !master) return;
  const [name, offset] = PULSES[Math.floor(Math.random() * PULSES.length)]!;
  melody = Math.min(1.18, Math.max(0.86, melody + (Math.random() - 0.5) * 0.16));
  void load(name).then((buffer) => {
    if (!buffer || !master) return;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const rate = 1.22 * pitch * melody * (1 + rise);
    src.playbackRate.value = rate;
    const gain = c.createGain();
    const t = c.currentTime;
    const len = 0.075 / rate + 0.03;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.006);
    gain.gain.setValueAtTime(volume, t + len * 0.6);
    gain.gain.linearRampToValueAtTime(0, t + len);
    src.connect(gain).connect(master);
    src.start(t, offset, 0.1);
  });
}

// ——— music ———

let current: { name: Music; el: HTMLAudioElement } | null = null;
let wanted: Music | null = null;

function fade(el: HTMLAudioElement, to: number, done?: () => void): void {
  const from = el.volume;
  const start = performance.now();
  const step = () => {
    const f = Math.min(1, (performance.now() - start) / FADE_MS);
    el.volume = from + (to - from) * f;
    if (f < 1) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}

/** Switch the background music (null = silence); cross-fades, keeps playing if it is already the track. */
export function music(name: Music | null): void {
  wanted = name;
  if (!unlocked || !sound.on) return;
  if (current?.name === name) return;
  const old = current;
  if (old) fade(old.el, 0, () => old.el.pause());
  current = null;
  if (!name) return;
  const el = new Audio(`/audio/music/${name}.m4a`);
  el.loop = true;
  el.volume = 0;
  void el.play().then(() => fade(el, MUSIC_VOLUME)).catch(() => {});
  current = { name, el };
}

/** Mute / unmute everything; remembered in the browser. */
export function setSound(on: boolean): void {
  sound.on = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // ignore: the choice is simply not remembered
  }
  if (!on) {
    current?.el.pause();
    current = null;
  } else {
    music(wanted);
    cluck();
  }
}

/** First key press or click: audio may start now (browser autoplay rules). */
function unlock(): void {
  if (unlocked) return;
  unlocked = true;
  void context()?.resume();
  music(wanted);
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, unlock, { once: false, capture: true });
  // Every game-styled button clicks.
  window.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement | null)?.closest('.btn, .btn-ghost, .card-link');
    if (el && !(el as HTMLButtonElement).disabled) sfx('ui_click', { volume: 0.5 });
  });
}
