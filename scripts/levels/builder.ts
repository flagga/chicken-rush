/**
 * Small authoring API for the race track: everything is placed on the 32 px tile grid (LEVEL_ART_SPEC.md), sizes of
 * object blocks and deco come from the art rules / delivered PNGs, so level data and art cannot drift apart.
 * Coordinates are tiles: `tx` from the left, `ty` from the top; a "floor" row is the walkable top surface.
 */
import { existsSync, readFileSync } from 'node:fs';
import { ART_SCALE, COMMON_ART, COMMON_PIECES, OBJECT_BLOCKS, TILE, WORLD_PIECES, type LevelInput } from '../../packages/protocol/src/index.ts';

type Motion = { path: Array<{ x: number; y: number }>; period: number; mode?: 'pingpong' | 'loop'; phase?: number };
type Solid = LevelInput['solids'][number];
export type DecoOpts = { layer?: 'back' | 'front'; flipX?: boolean; dx?: number; dy?: number; hang?: boolean; scale?: number };

const artDir = new URL('../../assets/level/', import.meta.url);
const px = (tiles: number) => tiles * TILE;
/** The chicken's collider (game-config physics.collider) for respawn checks. */
const COLLIDER = { w: 28, h: 36 };
/** Ground a respawned chicken needs ahead of it. */
const RESPAWN_RUNWAY = 3 * 32;
/** Feet are on the floor; the progress path runs through the body. */
const BODY = 18;

/** PNG size from the header, so deco keeps its delivered proportions (world px = PNG / 2). */
export function decoSize(kind: string): { w: number; h: number } {
  const world = COMMON_PIECES[kind] ? COMMON_ART : kind.split('_')[0]!;
  const file = new URL(`${world}/${kind}.png`, artDir);
  if (!existsSync(file)) throw new Error(`deco ${kind}: ${world}/${kind}.png not delivered`);
  const head = readFileSync(file).subarray(16, 24);
  return { w: head.readUInt32BE(0) / ART_SCALE, h: head.readUInt32BE(4) / ART_SCALE };
}

export class LevelBuilder {
  private readonly solids: Solid[] = [];
  private readonly level: LevelInput;
  private n = 0;

  constructor(opts: { id: string; name: string; kind: 'race' | 'training'; widthTiles: number; heightTiles: number; spawn: { tx: number; floor: number } }) {
    this.level = {
      id: opts.id,
      version: 1,
      name: opts.name,
      kind: opts.kind,
      bounds: { width: px(opts.widthTiles), height: px(opts.heightTiles) },
      spawn: { x: px(opts.spawn.tx), y: px(opts.spawn.floor) },
      solids: this.solids,
      movingPlatforms: [],
      hazards: [],
      checkpoints: [],
      finish: { x: 0, y: 0, w: 1, h: 1 },
      progressPath: [],
      zones: [],
      decorations: [],
      regions: [],
    };
  }

  private id(prefix: string): string {
    return `${prefix}-${++this.n}`;
  }

  /** World skin for a stretch of track; the backgrounds' bottom edge sits two rows below the floor row `floor`. */
  region(world: string, tx: number, tw: number, floor: number): this {
    this.level.regions!.push({ id: this.id(world), world, x: px(tx), w: px(tw), horizon: px(floor + 2) });
    return this;
  }

  /** Solid ground block drawn with the world's tiles; at least 2×2 tiles so all nine tile kinds fit. */
  ground(tx: number, floor: number, tw: number, th: number, surface?: { kind: 'ice' } | { kind: 'conveyor'; speed: number }): this {
    if (tw < 2 || th < 2) throw new Error(`ground at ${tx}/${floor}: at least 2×2 tiles`);
    this.solids.push({
      x: px(tx),
      y: px(floor),
      w: px(tw),
      h: px(th),
      ...(surface?.kind === 'ice' ? { surface: 'ice' as const } : {}),
      ...(surface?.kind === 'conveyor' ? { surface: 'conveyor' as const, conveyorSpeed: surface.speed } : {}),
    });
    return this;
  }

  /** Ground from `floor` down to the bottom of the level. */
  floor(tx: number, tw: number, floor: number): this {
    return this.ground(tx, floor, tw, this.level.bounds.height / TILE - floor);
  }

  /** One-way plank (16 px collision) with its top on row `floor`; at least 3 tiles (two ends + middle). */
  plank(tx: number, floor: number, tw: number): this {
    if (tw < 3) throw new Error(`plank at ${tx}/${floor}: at least 3 tiles`);
    this.solids.push({ x: px(tx), y: px(floor), w: px(tw), h: 16, oneWay: true });
    return this;
  }

  /** Object block standing on row `floor` (its size is fixed by the art rules). */
  object(look: keyof typeof OBJECT_BLOCKS & string, tx: number, floor: number): this {
    const s = OBJECT_BLOCKS[look]!;
    this.solids.push({ x: px(tx), y: px(floor) - s.h, w: s.w, h: s.h, look });
    return this;
  }

  /**
   * A desk you stand on or run under: the desk art as decoration and a jump-through top (its legs do not collide),
   * so it behaves the way it looks.
   */
  desk(tx: number, floor: number): this {
    const s = OBJECT_BLOCKS.buero_desk!;
    this.deco('buero_desk', tx, floor);
    this.solids.push({ x: px(tx), y: px(floor) - s.h, w: s.w, h: 16, oneWay: true, look: 'none' });
    return this;
  }

  /**
   * Trampoline standing on row `floor`: 2 tiles wide, 1 tile high, throws a chicken landing on it `tiles` tiles high
   * (apex above its top). Hop over it to stay on the lower way.
   */
  trampoline(tx: number, floor: number, tiles: number): this {
    this.solids.push({ x: px(tx), y: px(floor) - TILE, w: 2 * TILE, h: TILE, look: 'trampoline', bounce: tiles * TILE });
    return this;
  }

  /** Row of spikes lying on row `floor`. */
  spikes(tx: number, floor: number, count: number): this {
    const s = WORLD_PIECES.spikes;
    this.level.hazards!.push({ id: this.id('spikes'), x: px(tx), y: px(floor) - s.h, w: s.w * count, h: s.h, kind: 'spikes' });
    return this;
  }

  /** Saw with its centre at tile (tx, ty); the motion path is in tiles relative to that. */
  saw(tx: number, ty: number, motion?: Motion): this {
    const s = WORLD_PIECES.saw;
    this.level.hazards!.push({
      id: this.id('saw'),
      x: px(tx) - s.w / 2,
      y: px(ty) - s.h / 2,
      w: s.w,
      h: s.h,
      kind: 'saw',
      ...(motion ? { motion: { ...motion, path: motion.path.map((p) => ({ x: px(p.x), y: px(p.y) })) } } : {}),
    });
    return this;
  }

  /** Vertical laser barrier (16 px wide) in tile column `tx`, from row `top` for `rows` tiles; optional motion. */
  laser(tx: number, top: number, rows: number, motion?: Motion): this {
    this.level.hazards!.push({
      id: this.id('laser'),
      x: px(tx) + (TILE - 16) / 2,
      y: px(top),
      w: 16,
      h: px(rows),
      kind: 'laser',
      ...(motion ? { motion: { ...motion, path: motion.path.map((p) => ({ x: px(p.x), y: px(p.y) })) } } : {}),
    });
    return this;
  }

  /**
   * Wrecking ball hanging from tile point (tx, row) on a chain of `length` tiles, swinging ±`swing` degrees. The arc
   * is a polyline the physics follows back and forth; the chain is drawn to the anchor.
   */
  wreckingBall(tx: number, row: number, length: number, swing: number, period: number, phase = 0): this {
    const s = WORLD_PIECES.wrecking_ball;
    const pivot = { x: px(tx), y: px(row) };
    const at = (deg: number) => ({ x: pivot.x + Math.sin((deg * Math.PI) / 180) * px(length), y: pivot.y + Math.cos((deg * Math.PI) / 180) * px(length) });
    const steps = 10;
    const points = Array.from({ length: steps + 1 }, (_, i) => at(-swing + (2 * swing * i) / steps));
    const start = points[0]!;
    this.level.hazards!.push({
      id: this.id('wrecking'),
      x: Math.round(start.x - s.w / 2),
      y: Math.round(start.y - s.h / 2),
      w: s.w,
      h: s.h,
      kind: 'saw',
      look: 'comic_wrecking_ball',
      anchor: pivot,
      motion: { path: points.map((p) => ({ x: Math.round(p.x - start.x), y: Math.round(p.y - start.y) })), period, mode: 'pingpong', phase },
    });
    return this;
  }

  water(tx: number, ty: number, tw: number, th: number): this {
    this.level.hazards!.push({ id: this.id('water'), x: px(tx), y: px(ty), w: px(tw), h: px(th), kind: 'water' });
    return this;
  }

  /** Moving platform (fixed art size 128×32, 16 px collision) with its top on row `floor`; path in tiles. */
  moving(tx: number, floor: number, motion: Motion): this {
    this.level.movingPlatforms!.push({
      id: this.id('moving'),
      x: px(tx),
      y: px(floor),
      w: WORLD_PIECES.moving.w,
      h: 16,
      motion: { ...motion, path: motion.path.map((p) => ({ x: px(p.x), y: px(p.y) })) },
    });
    return this;
  }

  /** Physics zone over the full level height (e.g. underwater: lower gravity, slower falling). */
  zone(tx: number, tw: number, gravityScale: number, fallSpeedScale: number): this {
    this.level.zones!.push({ id: this.id('zone'), x: px(tx), y: 0, w: px(tw), h: this.level.bounds.height, gravityScale, fallSpeedScale });
    return this;
  }

  /** Mandatory checkpoint: a trigger column from row `top` to `bottom`, respawn on row `floor`. */
  checkpoint(tx: number, top: number, bottom: number, floor: number): this {
    const order = this.level.checkpoints.length + 1;
    this.level.checkpoints.push({ id: `cp-${order}`, order, x: px(tx), y: px(top), w: 40, h: px(bottom - top), spawn: { x: px(tx) + 40, y: px(floor) } });
    return this;
  }

  finish(tx: number, floor: number): this {
    this.level.finish = { x: px(tx), y: px(floor) - 192, w: 64, h: 192 };
    return this;
  }

  /**
   * The Golden Nest as the finish (STORY.md): the nest on its plinth standing on row `floor`, the Golden Chicken
   * statue in it, a solid invisible block under the nest's bowl (2 tiles, any chicken jumps that) and the finish zone
   * above the bowl, reaching 8 px into the block. A chicken running into the nest's side does not finish: you jump in.
   */
  goldenNest(tx: number, floor: number): this {
    const nest = decoSize('golden_nest');
    const statue = decoSize('golden_statue');
    const top = px(floor) - 2 * TILE;
    const x = px(tx) + TILE;
    const w = nest.w - 2 * TILE;
    this.deco('golden_nest', tx, floor);
    this.level.decorations!.push({ kind: 'golden_statue', x: px(tx) + nest.w / 2 - statue.w / 2, y: top + 6 - statue.h, w: statue.w, h: statue.h });
    this.solids.push({ x, y: top, w, h: 2 * TILE, look: 'none' });
    this.level.finish = { x, y: top - 192, w, h: 200 };
    return this;
  }

  /** A short text sign (training ground), its bottom on row `floor`. */
  label(text: string, tx: number, floor: number): this {
    this.level.decorations!.push({ kind: 'label', label: text, x: px(tx), y: px(floor) - 24, w: text.length * 9, h: 24 });
    return this;
  }

  /** Deco standing on row `floor` (or hanging from it with `hang`), size from the delivered PNG. */
  deco(kind: string, tx: number, floor: number, opts: DecoOpts = {}): this {
    const base = decoSize(kind);
    const s = { w: base.w * (opts.scale ?? 1), h: base.h * (opts.scale ?? 1) };
    this.level.decorations!.push({
      kind,
      x: px(tx) + (opts.dx ?? 0),
      y: (opts.hang ? px(floor) : px(floor) - s.h) + (opts.dy ?? 0),
      w: s.w,
      h: s.h,
      ...(opts.layer ? { layer: opts.layer } : {}),
      ...(opts.flipX ? { flipX: true } : {}),
    });
    return this;
  }

  /** Appends to the standard route for progress/DNF ranking, as (tile x, floor row) points; sections chain up. */
  path(points: Array<[number, number]>): this {
    this.level.progressPath.push(...points.map(([tx, floor]) => ({ x: px(tx), y: px(floor) - BODY })));
    return this;
  }

  build(): LevelInput {
    this.checkRespawns();
    return this.level;
  }

  /**
   * Every checkpoint must put the chicken back on solid ground (not inside an object) with at least RESPAWN_RUNWAY px
   * of the same ground ahead, so holding "right" after a respawn does not drop it straight into the next pit.
   */
  private checkRespawns(): void {
    const bad: string[] = [];
    for (const cp of this.level.checkpoints) {
      const { x, y } = cp.spawn;
      const inside = this.solids.some((s) => !s.oneWay && x + COLLIDER.w > s.x && x < s.x + s.w && y - COLLIDER.h < s.y + s.h && y > s.y);
      const ground = this.solids.filter((s) => !s.oneWay && s.y === y && x + COLLIDER.w > s.x && x < s.x + s.w);
      // Ground ahead continues across directly adjoining blocks at the same height (e.g. floor → conveyor).
      let end = Math.max(0, ...ground.map((s) => s.x + s.w));
      for (let next = this.solids.find((s) => !s.oneWay && s.y === y && s.x === end); next; next = this.solids.find((s) => !s.oneWay && s.y === y && s.x === end)) end = next.x + next.w;
      const ahead = end - (x + COLLIDER.w);
      if (inside || !ground.length || ahead < RESPAWN_RUNWAY) bad.push(`${cp.id} at tile ${(x / TILE).toFixed(1)}: ${inside ? 'inside an object' : !ground.length ? 'no ground' : `only ${Math.round(ahead)} px of ground ahead`}`);
    }
    if (bad.length) throw new Error(`${this.level.id}: bad respawn points\n  ${bad.join('\n  ')}`);
  }
}
