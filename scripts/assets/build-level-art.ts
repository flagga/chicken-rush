/**
 * Checks the track art in assets/level/<world|common>/ against docs/LEVEL_ART_SPEC.md and packs it for the game:
 * one atlas per folder (tiles, objects, hazards, deco; untrimmed, edges extruded against seams) plus the large
 * backgrounds and transitions as separate images, and a manifest the game reads to know what exists.
 *
 *   node scripts/assets/build-level-art.ts           → apps/web/public/art/level/
 *   node scripts/assets/build-level-art.ts --check   → validation only
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { MaxRectsPacker } from 'maxrects-packer';
import { PNG } from 'pngjs';
import { artRule, BACKGROUND_SIZE, COMMON_ART, LEVEL_WORLDS, type LevelArtManifest } from '../../packages/protocol/src/index.ts';

const root = new URL('../../', import.meta.url);
const src = new URL('assets/level/', root);
const out = new URL('apps/web/public/art/level/', root);
const check = process.argv.includes('--check');
/** Extruded border per frame (copies of the edge pixels) plus 2 px gap. */
const EXTRUDE = 2;
const GAP = 2;

const errors: string[] = [];
const warnings: string[] = [];
const manifest: LevelArtManifest = { version: 1, folders: {} };
if (!check) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
}

for (const folder of [...LEVEL_WORLDS, COMMON_ART]) {
  const dir = new URL(`${folder}/`, src);
  if (!existsSync(dir)) continue;
  const sprites: Array<{ name: string; png: PNG }> = [];
  const backgrounds: string[] = [];
  const transitions: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png')).sort()) {
    const name = file.slice(0, -4);
    const png = PNG.sync.read(readFileSync(new URL(file, dir)));
    const rule = artRule(folder, name);
    const where = `${folder}/${file}`;
    if (rule.kind === 'unknown') {
      warnings.push(`${where}: name not in LEVEL_ART_SPEC (ignored)`);
      continue;
    }
    const want = rule.kind === 'background' ? BACKGROUND_SIZE : rule.kind === 'fixed' ? rule : null;
    if (want && (png.width !== want.width || png.height !== want.height)) {
      errors.push(`${where}: ${png.width}×${png.height}, expected ${want.width}×${want.height}`);
      continue;
    }
    if (rule.kind === 'background') backgrounds.push(name.slice(folder.length + 4));
    else if (name.startsWith('transition_')) transitions.push(name);
    else sprites.push({ name, png });
    if (!check && (rule.kind === 'background' || name.startsWith('transition_'))) copyFileSync(new URL(file, dir), new URL(file, out));
  }

  if (sprites.length && !check) {
    const pad = EXTRUDE * 2 + GAP;
    const packer = new MaxRectsPacker<{ width: number; height: number; x: number; y: number; data: (typeof sprites)[number] }>(4096, 4096, 0, {
      smart: true,
      pot: false,
      square: false,
      allowRotation: false,
    });
    packer.addArray(sprites.map((s) => ({ width: s.png.width + pad, height: s.png.height + pad, x: 0, y: 0, data: s })) as never);
    if (packer.bins.length !== 1) throw new Error(`${folder}: art does not fit into one 4096² atlas`);
    const bin = packer.bins[0]!;
    const atlas = new PNG({ width: bin.width, height: bin.height });
    const frames: Record<string, unknown> = {};
    for (const rect of bin.rects as unknown as Array<{ x: number; y: number; data: (typeof sprites)[number] }>) {
      const { png, name } = rect.data;
      const x0 = rect.x + EXTRUDE;
      const y0 = rect.y + EXTRUDE;
      // Extrude: every pixel of the padded area takes the colour of the nearest edge pixel, so filtering at tile
      // borders samples the tile itself instead of transparent gaps.
      for (let y = -EXTRUDE; y < png.height + EXTRUDE; y++) {
        for (let x = -EXTRUDE; x < png.width + EXTRUDE; x++) {
          const sx = Math.min(png.width - 1, Math.max(0, x));
          const sy = Math.min(png.height - 1, Math.max(0, y));
          const s = (sy * png.width + sx) * 4;
          const d = ((y0 + y) * atlas.width + (x0 + x)) * 4;
          for (let c = 0; c < 4; c++) atlas.data[d + c] = png.data[s + c]!;
        }
      }
      frames[name] = {
        frame: { x: x0, y: y0, w: png.width, h: png.height },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: png.width, h: png.height },
        sourceSize: { w: png.width, h: png.height },
      };
    }
    writeFileSync(new URL(`${folder}.png`, out), PNG.sync.write(atlas));
    writeFileSync(new URL(`${folder}.json`, out), JSON.stringify({ frames, meta: { image: `${folder}.png`, size: { w: bin.width, h: bin.height }, scale: '1', app: 'chicken-rush build-level-art' } }));
  }
  manifest.folders[folder] = { frames: sprites.map((s) => s.name), backgrounds, transitions };
}

for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) {
  console.error(`level art check failed:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
const summary = Object.entries(manifest.folders)
  .map(([f, m]) => `${f} ${m.frames.length}+${m.backgrounds.length} bg`)
  .join(', ');
if (check) {
  console.log(`level art ok: ${summary || 'nothing delivered yet'}`);
} else {
  writeFileSync(new URL('manifest.json', out), JSON.stringify(manifest));
  console.log(`level art → apps/web/public/art/level/ (${summary || 'empty'})`);
}
