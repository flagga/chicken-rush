/**
 * Writes one guide image per equipment template for the artists: the chicken in the rest pose (current PNGs) with
 * the template regions marked, i.e. where every variant of that slot has to be drawn (ASSET_SPEC.md §4).
 *
 *   node scripts/assets/make-template-guides.ts   → docs/asset-templates/<template>.png
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { parseChickenAssets, type Region } from '../../packages/protocol/src/index.ts';

const root = new URL('../../', import.meta.url);
const src = new URL('assets/chicken/', root);
const out = new URL('docs/asset-templates/', root);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, src), 'utf8'));
const assets = parseChickenAssets(read('rig.json'), read('animations.json'), read('equipment.json'));
const { width: W, height: H } = assets.rig.canvas;

/** Straight-alpha "over" of `top` onto `dst`, scaled by `opacity`. */
function over(dst: PNG, top: PNG, opacity = 1): void {
  for (let i = 0; i < dst.data.length; i += 4) {
    const sa = (top.data[i + 3]! / 255) * opacity;
    if (sa === 0) continue;
    const da = dst.data[i + 3]! / 255;
    const a = sa + da * (1 - sa);
    for (let c = 0; c < 3; c++) dst.data[i + c] = Math.round((top.data[i + c]! * sa + dst.data[i + c]! * da * (1 - sa)) / a);
    dst.data[i + 3] = Math.round(a * 255);
  }
}

function region(png: PNG, r: Region, rgb: [number, number, number]): void {
  for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(H, r.y + r.height); y++) {
    for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(W, r.x + r.width); x++) {
      const border = x - r.x < 3 || y - r.y < 3 || r.x + r.width - x <= 3 || r.y + r.height - y <= 3;
      const i = (y * W + x) * 4;
      const a = border ? 1 : 0.18;
      for (let c = 0; c < 3; c++) png.data[i + c] = Math.round(rgb[c]! * a + png.data[i + c]! * (1 - a));
      png.data[i + 3] = Math.max(png.data[i + 3]!, border ? 255 : 120);
    }
  }
}

const load = (name: string) => {
  const f = new URL(`textures/${name}.png`, src);
  return existsSync(f) ? PNG.sync.read(readFileSync(f)) : null;
};

// The chicken in the rest pose, slightly faded so the regions stand out.
const chicken = new PNG({ width: W, height: H });
for (const p of [...assets.rig.parts].sort((a, b) => a.z - b.z)) {
  const png = load(p.texture);
  if (png) over(chicken, png);
}

mkdirSync(out, { recursive: true });
const colors: Array<[number, number, number]> = [[2, 136, 209], [233, 30, 99], [67, 160, 71], [255, 143, 0]];
for (const [id, tpl] of Object.entries(assets.equipment.templates)) {
  const png = new PNG({ width: W, height: H });
  png.data.fill(255);
  over(png, chicken, 0.55);
  const regions = [...tpl.layers.map((l) => l.region), ...tpl.replaces.map((r) => r.region)].filter((r): r is Region => !!r);
  regions.forEach((r, i) => region(png, r, colors[i % colors.length]!));
  writeFileSync(new URL(`${id}.png`, out), PNG.sync.write(png));
  console.log(`docs/asset-templates/${id}.png (${regions.length} regions)`);
}
