/**
 * Writes PLACEHOLDER PNGs for every texture the chicken asset files reference, so the rig system can be built and
 * tested before the illustrated artwork exists. Flat, deliberately crude shapes in the rest pose on the shared
 * 512×512 canvas (ASSET_SPEC.md). Existing files are kept unless --force is given, so real art is never overwritten.
 *
 *   node scripts/assets/make-placeholders.ts [--force]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { parseChickenAssets, referencedTextures } from '../../packages/protocol/src/index.ts';

const root = new URL('../../assets/chicken/', import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
const assets = parseChickenAssets(read('rig.json'), read('animations.json'), read('equipment.json'));
const { width: W, height: H } = assets.rig.canvas;
const force = process.argv.includes('--force');

type RGBA = [number, number, number, number];
const hex = (h: string, a = 255): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
const INK = hex('#3a2313');
const WHITE = hex('#ffffff');

class Canvas {
  png = new PNG({ width: W, height: H });
  plot(x: number, y: number, c: RGBA) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    const a = c[3] / 255;
    const d = this.png.data;
    const da = d[i + 3]! / 255;
    const oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) d[i + k] = oa === 0 ? 0 : Math.round((c[k]! * a + d[i + k]! * da * (1 - a)) / oa);
    d[i + 3] = Math.round(oa * 255);
  }
  /** Fills where `inside(x, y)` returns a signed distance-like value <= 0; draws an outline band of `stroke` px. */
  shape(bounds: [number, number, number, number], dist: (x: number, y: number) => number, fill: RGBA, stroke = 7) {
    const [x0, y0, x1, y1] = bounds.map(Math.round) as [number, number, number, number];
    for (let y = Math.max(0, y0 - stroke); y <= Math.min(H - 1, y1 + stroke); y++) {
      for (let x = Math.max(0, x0 - stroke); x <= Math.min(W - 1, x1 + stroke); x++) {
        const d = dist(x + 0.5, y + 0.5);
        if (d <= -stroke / 2) this.plot(x, y, fill);
        else if (d <= stroke / 2 && stroke > 0) this.plot(x, y, INK);
      }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, fill: RGBA, stroke = 7) {
    // Approximate signed distance for an ellipse (good enough for placeholders).
    this.shape([cx - rx, cy - ry, cx + rx, cy + ry], (x, y) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry), fill, stroke);
  }
  rect(x0: number, y0: number, x1: number, y1: number, fill: RGBA, stroke = 7) {
    this.shape([x0, y0, x1, y1], (x, y) => Math.max(x0 - x, x - x1, y0 - y, y - y1), fill, stroke);
  }
  polygon(pts: Array<[number, number]>, fill: RGBA, stroke = 7) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const segDist = (x: number, y: number) =>
      Math.min(...pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length]!;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)));
        return Math.hypot(a[0] + t * (b[0] - a[0]) - x, a[1] + t * (b[1] - a[1]) - y);
      }));
    const inside = (x: number, y: number) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i]!;
        const [xj, yj] = pts[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    this.shape([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], (x, y) => (inside(x, y) ? -segDist(x, y) : segDist(x, y)), fill, stroke);
  }
  line(ax: number, ay: number, bx: number, by: number, width: number, c: RGBA) {
    this.polygon([[ax, ay - width / 2], [bx, by - width / 2], [bx, by + width / 2], [ax, ay + width / 2]], c, 0);
  }
  save(name: string) {
    writeFileSync(new URL(`textures/${name}.png`, root), PNG.sync.write(this.png));
  }
}

/** Draw functions per texture name. Masks repeat the feather area in white without the outline. */
const draw: Record<string, (c: Canvas) => void> = {
  body: (c) => c.ellipse(250, 300, 125, 118, hex('#f5f0e6')),
  body_mask: (c) => c.ellipse(250, 300, 118, 111, WHITE, 0),
  wing_front: (c) => c.ellipse(205, 335, 62, 40, hex('#ede6d8')),
  wing_front_mask: (c) => c.ellipse(205, 335, 55, 33, WHITE, 0),
  wing_back: (c) => c.ellipse(285, 305, 48, 30, hex('#d9d0c0')),
  wing_back_mask: (c) => c.ellipse(285, 305, 41, 23, WHITE, 0),
  leg_front: (c) => c.rect(271, 405, 280, 468, hex('#ffa726'), 5),
  foot_front: (c) => c.ellipse(287, 476, 28, 10, hex('#ffa726'), 5),
  leg_back: (c) => c.rect(221, 405, 230, 468, hex('#e08a1e'), 5),
  foot_back: (c) => c.ellipse(237, 476, 28, 10, hex('#e08a1e'), 5),
  eyes: (c) => {
    c.ellipse(318, 212, 24, 28, WHITE, 6);
    c.ellipse(360, 210, 19, 24, WHITE, 6);
    c.ellipse(326, 216, 10, 11, hex('#1d1d1d'), 0);
    c.ellipse(365, 214, 8, 10, hex('#1d1d1d'), 0);
  },
  eyes_hit: (c) => {
    for (const [x, y] of [[318, 212], [360, 210]] as const) {
      c.line(x - 14, y - 14, x + 14, y + 14, 8, INK);
      c.line(x - 14, y + 14, x + 14, y - 14, 8, INK);
    }
  },
  eyes_happy: (c) => {
    for (const [x, y] of [[318, 215], [360, 213]] as const) {
      c.line(x - 16, y + 6, x, y - 8, 8, INK);
      c.line(x, y - 8, x + 16, y + 6, 8, INK);
    }
  },
  beak: (c) => c.polygon([[372, 228], [436, 250], [372, 274]], hex('#ffb300')),
  comb: (c) => {
    c.ellipse(282, 160, 20, 22, hex('#e53935'));
    c.ellipse(310, 148, 22, 26, hex('#e53935'));
    c.ellipse(338, 162, 19, 21, hex('#e53935'));
  },
  hair_mohawk: (c) => c.polygon([[262, 178], [276, 90], [296, 150], [310, 70], [326, 150], [346, 92], [352, 178]], hex('#8e24aa')),
  hair_curls: (c) => [[272, 165], [300, 150], [330, 160]].forEach(([x, y]) => c.ellipse(x!, y!, 22, 22, hex('#795548'))),
  hair_swoop: (c) => c.polygon([[245, 190], [270, 130], [340, 115], [390, 140], [360, 160], [300, 160]], hex('#ffb300')),
  item_double_wings: (c) => c.polygon([[230, 220], [60, 430], [215, 420], [250, 300]], hex('#e53935')),
  item_sports_jersey: (c) => c.polygon([[140, 300], [360, 300], [352, 365], [148, 365]], hex('#1e88e5')),
  item_aero_wings_front: (c) => c.ellipse(195, 335, 82, 46, hex('#81d4fa')),
  item_aero_wings_back: (c) => c.ellipse(280, 300, 66, 36, hex('#4fc3f7')),
  item_eggshell_helmet: (c) => c.polygon([[225, 200], [240, 140], [300, 110], [360, 140], [380, 200]], hex('#fff8e1')),
  item_headphones: (c) => {
    c.polygon([[250, 190], [262, 130], [300, 112], [342, 130], [356, 190], [340, 190], [330, 140], [300, 128], [272, 140], [266, 190]], hex('#424242'));
    c.ellipse(258, 205, 18, 26, hex('#424242'));
  },
  item_racing_glasses: (c) => {
    c.line(230, 205, 300, 205, 10, INK);
    c.rect(296, 192, 340, 232, hex('#4fc3f7'), 6);
    c.rect(344, 192, 380, 230, hex('#4fc3f7'), 6);
  },
  item_sweatband: (c) => c.rect(245, 172, 370, 190, hex('#ffffff')),
  item_lucky_feather: (c) => c.ellipse(262, 120, 12, 40, hex('#66bb6a')),
  cosmetic_bow_tie: (c) => {
    c.polygon([[330, 290], [330, 318], [350, 304]], hex('#d81b60'), 5);
    c.polygon([[370, 290], [370, 318], [350, 304]], hex('#d81b60'), 5);
  },
  cosmetic_scarf: (c) => c.rect(270, 286, 380, 306, hex('#43a047')),
  cosmetic_monocle: (c) => {
    c.ellipse(318, 212, 30, 33, [0, 0, 0, 0], 6);
  },
  cosmetic_sunglasses: (c) => {
    c.rect(294, 198, 340, 226, hex('#212121'), 4);
    c.rect(344, 198, 380, 224, hex('#212121'), 4);
  },
  cosmetic_flower: (c) => {
    c.ellipse(258, 168, 16, 16, hex('#f06292'), 5);
    c.ellipse(258, 168, 6, 6, hex('#ffeb3b'), 0);
  },
  cosmetic_party_hat: (c) => c.polygon([[300, 50], [262, 170], [338, 170]], hex('#29b6f6')),
};
// Shoes: one shape per item, a front and a darker back version around each foot.
const shoe: Record<string, { color: string; top: number }> = {
  turbo_shoes: { color: '#e53935', top: 460 },
  mountain_boots: { color: '#6d4c41', top: 440 },
  flip_flops: { color: '#ffeb3b', top: 480 },
  ice_claws: { color: '#90a4ae', top: 470 },
};
for (const [item, { color, top }] of Object.entries(shoe)) {
  draw[`item_${item}_front`] = (c) => c.rect(258, top, 318, 490, hex(color));
  draw[`item_${item}_back`] = (c) => c.rect(208, top, 268, 490, hex(color, 220));
}

let written = 0;
for (const name of [...referencedTextures(assets)].sort()) {
  const file = new URL(`textures/${name}.png`, root);
  if (existsSync(file) && !force) continue;
  const fn = draw[name];
  if (!fn) {
    console.warn(`no placeholder drawing for ${name}`);
    continue;
  }
  const c = new Canvas();
  fn(c);
  c.save(name);
  written++;
}
console.log(`placeholders written: ${written}`);
