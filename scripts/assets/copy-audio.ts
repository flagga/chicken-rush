/**
 * Copies the delivered sounds (assets/audio, credits in docs/CREDITS.md) to apps/web/public/audio and checks that every
 * file the game plays exists.
 *
 *   node scripts/assets/copy-audio.ts           → copy
 *   node scripts/assets/copy-audio.ts --check   → only check that all files are delivered
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { MUSIC, SFX } from '../../apps/web/src/audio-files.ts';

const src = new URL('../../assets/audio/', import.meta.url);
const out = new URL('../../apps/web/public/audio/', import.meta.url);
const check = process.argv.includes('--check');
const files = [...SFX.map((n) => `sfx/${n}.m4a`), ...MUSIC.map((n) => `music/${n}.m4a`)];
const missing = files.filter((f) => !existsSync(new URL(f, src)));
if (missing.length) {
  console.error(`audio missing in assets/audio: ${missing.join(', ')}`);
  process.exit(1);
}
if (!check) {
  for (const dir of ['sfx/', 'music/']) mkdirSync(new URL(dir, out), { recursive: true });
  for (const f of files) copyFileSync(new URL(f, src), new URL(f, out));
  // Drop copies of sounds the game no longer plays.
  for (const dir of ['sfx/', 'music/']) {
    for (const name of readdirSync(new URL(dir, out))) if (!files.includes(dir + name)) rmSync(new URL(dir + name, out));
  }
}
console.log(`audio ok: ${SFX.length} effects, ${MUSIC.length} music tracks${check ? '' : ' → apps/web/public/audio'}`);
