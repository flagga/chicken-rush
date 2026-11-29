/**
 * Packs every PNG in assets/chicken/textures into one texture atlas for Phaser (JSON hash format with trimming),
 * after checking that the three asset files are valid and every referenced texture exists. Warns when an item's
 * artwork leaves its template region (equipment.json), because all variants of a slot must share one shape.
 *
 *   node scripts/assets/build-atlas.ts           → apps/web/public/art/chicken/chicken.{png,json}
 *   node scripts/assets/build-atlas.ts --check   → validation only
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MaxRectsPacker } from 'maxrects-packer';
import { PNG } from 'pngjs';
import { parseChickenAssets, textureList, validateChickenAssets } from '../../packages/protocol/src/index.ts';

const root = new URL('../../', import.meta.url);
const src = new URL('assets/chicken/', root);
const out = new URL('apps/web/public/art/chicken/', root);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, src), 'utf8'));

const assets = parseChickenAssets(read('rig.json'), read('animations.json'), read('equipment.json'));
const files = readdirSync(new URL('textures/', src)).filter((f) => f.endsWith('.png'));
const available = new Set(files.map((f) => f.slice(0, -4)));
const issues = validateChickenAssets(assets, available);
if (issues.length) {
  console.error(`asset check failed:\n  ${issues.join('\n  ')}`);
  process.exit(1);
}
const PADDING = 2;
interface Sprite { name: string; png: PNG; trim: { x: number; y: number; w: number; h: number } }
const sprites: Sprite[] = files.map((f) => {
  const png = PNG.sync.read(readFileSync(new URL(`textures/${f}`, src)));
  const { width: w, height: h } = assets.rig.canvas;
  if (png.width !== w || png.height !== h) throw new Error(`${f}: ${png.width}×${png.height}, expected the shared canvas ${w}×${h}`);
  // Trim fully transparent borders; Phaser restores the original placement from spriteSourceSize.
  let x0 = png.width, y0 = png.height, x1 = -1, y1 = -1;
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
    if (png.data[(y * png.width + x) * 4 + 3]! > 0) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  const trim = x1 < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  return { name: f.slice(0, -4), png, trim };
});

const listed = textureList(assets);
const unused = [...available].filter((n) => !listed.some((t) => t.name === n));
if (unused.length) console.warn(`unreferenced textures (packed anyway): ${unused.join(', ')}`);
// Template regions: the trimmed artwork must stay inside, otherwise this variant does not fit like the others.
const outside: string[] = [];
for (const t of listed) {
  const s = sprites.find((x) => x.name === t.name);
  const r = t.region;
  if (!s || !r) continue;
  const { x, y, w, h } = s.trim;
  if (x < r.x || y < r.y || x + w > r.x + r.width || y + h > r.y + r.height) {
    outside.push(`${t.name} (${t.owner}): artwork ${x},${y}–${x + w},${y + h} outside template region ${r.x},${r.y}–${r.x + r.width},${r.y + r.height}`);
  }
}
if (outside.length) console.warn(`outside template region:\n  ${outside.join('\n  ')}`);
const missingOptional = listed.filter((t) => t.optional && !available.has(t.name)).length;
if (process.argv.includes('--check')) {
  console.log(`assets ok: ${available.size} textures (${missingOptional} optional not provided)`);
  process.exit(0);
}

const packer = new MaxRectsPacker<{ width: number; height: number; x: number; y: number; data: Sprite }>(4096, 4096, PADDING, { smart: true, pot: false, square: false, allowRotation: false });
packer.addArray(sprites.map((s) => ({ width: s.trim.w, height: s.trim.h, x: 0, y: 0, data: s })) as never);
if (packer.bins.length !== 1) throw new Error(`textures do not fit into one 4096² atlas (${packer.bins.length} bins)`);
const bin = packer.bins[0]!;
const atlas = new PNG({ width: bin.width, height: bin.height });
const frames: Record<string, unknown> = {};
for (const rect of bin.rects as unknown as Array<{ x: number; y: number; data: Sprite }>) {
  const s = rect.data;
  PNG.bitblt(s.png, atlas, s.trim.x, s.trim.y, s.trim.w, s.trim.h, rect.x, rect.y);
  frames[s.name] = {
    frame: { x: rect.x, y: rect.y, w: s.trim.w, h: s.trim.h },
    rotated: false,
    trimmed: true,
    spriteSourceSize: s.trim,
    sourceSize: { w: s.png.width, h: s.png.height },
  };
}
mkdirSync(out, { recursive: true });
writeFileSync(new URL('chicken.png', out), PNG.sync.write(atlas));
writeFileSync(new URL('chicken.json', out), JSON.stringify({ frames, meta: { image: 'chicken.png', size: { w: bin.width, h: bin.height }, scale: '1', app: 'chicken-rush build-atlas' } }));
console.log(`atlas ${bin.width}×${bin.height} with ${sprites.length} frames → apps/web/public/art/chicken/`);
