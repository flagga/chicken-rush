/**
 * Scenery groups: deco is placed as small fixed compositions with a reason to be where it is, never as loose single
 * pieces. The rules every section follows:
 *  - everything rests on something: it stands on the ground or an object, hangs under a plank, leans against
 *    something or sticks to something. Only what floats anyway (fish, bubbles, comets, planets) floats;
 *  - a recurring element follows one rule everywhere (every desk is a full workstation, every nest lies in hay,
 *    a ladder marks a way up, a lantern hangs only where it has room below);
 *  - landmarks mark the places a player should recognise (barn door = a new room of the stall);
 *  - deco never hides a hazard or a landing spot; the front layer is only used at edges.
 * Sizes are world px (delivered PNG / 2); `decoSize` reads them from the PNGs so the groups fit the art.
 */
import { decoSize, type LevelBuilder } from './builder.ts';

const T = 32;
const size = (kind: string) => decoSize(kind);

// ——— Büro ———

/** A desk (8×4 tiles, stand on it or run under it) set up as a workstation: monitor with sticky notes, pencil cup, cable mess underneath. */
export function workstation(b: LevelBuilder, tx: number, floor: number): LevelBuilder {
  b.desk(tx, floor);
  // Cables lie on the floor between the desk legs (the desk is drawn over them).
  b.deco('buero_deco_cables', tx, floor, { dx: 80 });
  screen(b, tx, floor - 4, 36);
  return b.deco('buero_deco_pencil_cup', tx, floor - 4, { dx: 8 * T - size('buero_deco_pencil_cup').w - 24 });
}

/** Monitor standing on row `floor`, `dx` px from tile `tx`, with a sticky note on its right edge. */
export function screen(b: LevelBuilder, tx: number, floor: number, dx: number): LevelBuilder {
  const m = size('buero_deco_monitor');
  const n = size('buero_deco_sticky_notes');
  b.deco('buero_deco_monitor', tx, floor, { dx });
  return b.deco('buero_deco_sticky_notes', tx, floor, { dx: dx + m.w - n.w * 0.35, dy: -m.h + n.h * 0.6 + 6, scale: 0.6 });
}

/** A shelf board: the plank with a sticky note stuck to its front edge. */
export function shelf(b: LevelBuilder, tx: number, floor: number, tw: number): LevelBuilder {
  return b.plank(tx, floor, tw).deco('buero_deco_sticky_notes', tx, floor, { hang: true, dx: (tw * T) / 2, dy: 6, scale: 0.6 });
}

/** Two potted plants flanking something `w` px wide that starts at tile `tx` (e.g. the start gate). */
export function plantsAround(b: LevelBuilder, tx: number, floor: number, w: number): LevelBuilder {
  const p = size('buero_deco_plant');
  return b.deco('buero_deco_plant', tx, floor, { dx: -p.w - 4 }).deco('buero_deco_plant', tx, floor, { dx: w + 4, flipX: true });
}

// ——— Stall ———

/** A hay pile with an egg nest lying in it. */
export function nest(b: LevelBuilder, tx: number, floor: number, opts: { flipX?: boolean } = {}): LevelBuilder {
  const h = size('stall_deco_hay_pile');
  const n = size('stall_deco_egg_nest');
  return b.deco('stall_deco_hay_pile', tx, floor, opts).deco('stall_deco_egg_nest', tx, floor, { dx: (h.w - n.w) / 2, dy: -h.h + 12 });
}

/** An egg nest on top of an object (crate, bale) whose top is row `top`. */
export function nestOn(b: LevelBuilder, tx: number, top: number, objectW = 2 * T): LevelBuilder {
  return b.deco('stall_deco_egg_nest', tx, top, { dx: (objectW - size('stall_deco_egg_nest').w) / 2, dy: 2 });
}

/** Spilled hay at the foot of something. */
export function hay(b: LevelBuilder, tx: number, floor: number, opts: { flipX?: boolean; dx?: number } = {}): LevelBuilder {
  return b.deco('stall_deco_hay_pile', tx, floor, opts);
}

/** A chicken ladder leaning against a plank or ledge: its foot on row `floor`, its top reaching row `top` at tile `topTx`. */
export function ladder(b: LevelBuilder, topTx: number, floor: number, top: number): LevelBuilder {
  const l = size('stall_deco_chicken_ladder');
  const scale = ((floor - top) * T + 8) / l.h;
  return b.deco('stall_deco_chicken_ladder', topTx, floor, { dx: -l.w * scale + 10, scale });
}

/** A lantern hanging under a plank whose top is row `floor`; only used where ≥ 4 tiles stay free below. */
export function lantern(b: LevelBuilder, tx: number, floor: number): LevelBuilder {
  return b.deco('stall_deco_lantern', tx, floor, { hang: true, dy: 10, dx: -size('stall_deco_lantern').w / 2 });
}

/** A cobweb in the corner under the end of a plank or ledge (row `floor`), in front. */
export function cobweb(b: LevelBuilder, tx: number, floor: number, opts: { flipX?: boolean } = {}): LevelBuilder {
  return b.deco('stall_deco_cobweb', tx, floor, { hang: true, layer: 'front', dy: 8, dx: opts.flipX ? -size('stall_deco_cobweb').w : 0, ...opts });
}

/** A barn door standing on row `floor`: the landmark of a new room of the stall, with hay on either side. */
export function barnDoor(b: LevelBuilder, tx: number, floor: number, opts: { flipX?: boolean } = {}): LevelBuilder {
  const d = size('stall_deco_barn_door');
  const h = size('stall_deco_hay_pile');
  return b
    .deco('stall_deco_barn_door', tx, floor, opts)
    .deco('stall_deco_hay_pile', tx, floor, { dx: -h.w + 18 })
    .deco('stall_deco_hay_pile', tx, floor, { dx: d.w - 18, flipX: true });
}

// ——— Aquarium ———

/** A reef patch growing from the sand: kelp with coral at its foot (and a starfish if asked). */
export function reef(b: LevelBuilder, tx: number, floor: number, opts: { flipX?: boolean; starfish?: boolean } = {}): LevelBuilder {
  const k = size('aquarium_deco_kelp');
  b.deco('aquarium_deco_kelp', tx, floor, { flipX: opts.flipX }).deco('aquarium_deco_coral', tx, floor, { dx: opts.flipX ? -28 : k.w - 40, flipX: opts.flipX });
  if (opts.starfish) b.deco('aquarium_deco_starfish', tx, floor, { dx: opts.flipX ? k.w - 10 : -30, scale: 0.7 });
  return b;
}

/** A starfish lying on top of an object (row `top`) `objectW` px wide. */
export function starfishOn(b: LevelBuilder, tx: number, top: number, objectW: number): LevelBuilder {
  return b.deco('aquarium_deco_starfish', tx, top, { dx: objectW / 2 - 14, dy: 4, scale: 0.7 });
}

/** Air bubbles rising from a source `w` px wide whose top is row `top`; `count` puffs stacked into a column. */
export function bubbles(b: LevelBuilder, tx: number, top: number, w: number, count = 1): LevelBuilder {
  const s = size('aquarium_deco_bubbles');
  for (let i = 0; i < count; i++) b.deco('aquarium_deco_bubbles', tx, top, { dx: w / 2 - s.w / 2 + (i % 2 ? 10 : -4), dy: -i * (s.h - 6), flipX: i % 2 === 1 });
  return b;
}

/** The old diving helmet on row `floor` with air still bubbling out of it. */
export function divingHelmet(b: LevelBuilder, tx: number, floor: number, puffs = 1): LevelBuilder {
  const h = size('aquarium_deco_diving_helmet');
  return bubbles(b.deco('aquarium_deco_diving_helmet', tx, floor), tx, floor - h.h / T + 0.4, h.w, puffs);
}

// ——— Weltall ———

/** A crate (solid) with a satellite dish on top: a bit of the space station's equipment. */
export function dishOnCrate(b: LevelBuilder, tx: number, floor: number): LevelBuilder {
  return b.object('weltall_crate', tx, floor).deco('weltall_deco_satellite_dish', tx, floor - 2, { dx: (2 * T - size('weltall_deco_satellite_dish').w) / 2 + 4 });
}

/** Something in the sky, above the course but within view (`rows` above the floor): planets, comets, star clusters, satellites. */
export function sky(b: LevelBuilder, kind: string, tx: number, floor: number, rows: number, opts: { flipX?: boolean; scale?: number } = {}): LevelBuilder {
  return b.deco(kind, tx, floor - rows, opts);
}

// ——— Freistadt ———

/** Wall-mounted pieces sit on the face of a raised block (a house or the town wall), drawn in front of it. */
type Wall = { flipX?: boolean; dx?: number };
export function wallLantern(b: LevelBuilder, tx: number, row: number, opts: Wall = {}): LevelBuilder {
  return b.deco('freistadt_deco_lantern', tx, row, { layer: 'front', ...opts });
}
export function innSign(b: LevelBuilder, tx: number, row: number, opts: Wall = {}): LevelBuilder {
  return b.deco('freistadt_deco_inn_sign', tx, row, { layer: 'front', ...opts });
}
export function windowBox(b: LevelBuilder, tx: number, row: number, opts: Wall = {}): LevelBuilder {
  return b.deco('freistadt_deco_flower_box', tx, row, { layer: 'front', scale: 0.8, ...opts });
}

/** A clothesline tied between the ends of two planks on row `floor`, from tile `fromTx` to tile `toTx`. */
export function clothesline(b: LevelBuilder, fromTx: number, toTx: number, floor: number): LevelBuilder {
  const c = size('freistadt_deco_clothesline');
  const scale = ((toTx - fromTx) * T + 12) / c.w;
  return b.deco('freistadt_deco_clothesline', fromTx, floor, { hang: true, dx: -6, dy: -4, scale });
}

/** A tower standing behind the course with a lantern on either side of it. */
export function tower(b: LevelBuilder, kind: 'freistadt_deco_town_tower' | 'freistadt_deco_church_tower', tx: number, floor: number): LevelBuilder {
  const t = size(kind);
  const l = size('freistadt_deco_lantern');
  return b
    .deco(kind, tx, floor)
    .deco('freistadt_deco_lantern', tx, floor - 3, { dx: -l.w + 6, flipX: true })
    .deco('freistadt_deco_lantern', tx, floor - 3, { dx: t.w - 6 });
}

// ——— Comic ———

/** A water tank (solid) on a roof with a TV antenna fixed to its side. */
export function watertank(b: LevelBuilder, tx: number, floor: number): LevelBuilder {
  return b.object('comic_watertank', tx, floor).deco('comic_deco_antenna', tx, floor - 2, { dx: 3 * T - 8 });
}

/** The super-chicken statue lit by a searchlight standing to its left. */
export function statue(b: LevelBuilder, tx: number, floor: number): LevelBuilder {
  return b.deco('comic_deco_searchlight', tx, floor, { dx: -size('comic_deco_searchlight').w - 8 }).deco('comic_deco_super_chicken_statue', tx, floor);
}

/** A sound word bursting above a hazard (`rows` above the floor). */
export function soundWord(b: LevelBuilder, word: 'pow' | 'bam', tx: number, floor: number, rows: number): LevelBuilder {
  return b.deco(`comic_deco_${word}`, tx, floor - rows);
}
