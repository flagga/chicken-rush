import { z } from 'zod';

/**
 * Track/level schema shared by training and race maps (docs/ARCHITECTURE.md §10).
 * Coordinates in px, origin top-left, y grows downwards. Rectangles are x/y = top-left corner.
 * Moving things follow `path` deterministically as a function of elapsed race time.
 */

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]*$/);
const point = z.strictObject({ x: z.number(), y: z.number() });
const size = z.number().positive();
const rect = { x: z.number(), y: z.number(), w: size, h: size };

const Motion = z.strictObject({
  /** Offsets relative to the base position; first point should be {0,0}. */
  path: z.array(point).min(2),
  period: z.number().positive(),
  mode: z.enum(['pingpong', 'loop']).default('pingpong'),
  /** Phase offset in seconds. */
  phase: z.number().default(0),
});
export type Motion = z.infer<typeof Motion>;

const Solid = z.strictObject({
  ...rect,
  surface: z.enum(['normal', 'ice', 'conveyor']).default('normal'),
  /** px/s, positive = to the right; only for conveyor surfaces. */
  conveyorSpeed: z.number().default(0),
  /** Jump-through platform: collides only when landing from above. */
  oneWay: z.boolean().default(false),
});

const MovingPlatform = z.strictObject({ id, ...rect, motion: Motion });

const Hazard = z.strictObject({
  id,
  ...rect,
  kind: z.enum(['spikes', 'saw', 'water', 'laser']).default('spikes'),
  motion: Motion.optional(),
});

const Checkpoint = z.strictObject({
  id,
  /** 1-based, strictly increasing; every checkpoint is mandatory. */
  order: z.int().positive(),
  ...rect,
  spawn: point,
});

const PhysicsZone = z.strictObject({
  id,
  ...rect,
  gravityScale: z.number().min(0).max(2).default(1),
  fallSpeedScale: z.number().min(0.05).max(2).default(1),
});

const Decoration = z.strictObject({
  ...rect,
  kind: z.string(),
  label: z.string().optional(),
});

export const LevelSchema = z
  .strictObject({
    $schema: z.string().optional(),
    id,
    version: z.int().positive(),
    name: z.string().min(1),
    kind: z.enum(['training', 'race']),
    bounds: z.strictObject({ width: size, height: size }),
    spawn: point,
    solids: z.array(Solid),
    movingPlatforms: z.array(MovingPlatform).default([]),
    hazards: z.array(Hazard).default([]),
    checkpoints: z.array(Checkpoint),
    finish: z.strictObject(rect),
    /** Polyline from spawn to finish along the standard route; used for progress / DNF ranking. */
    progressPath: z.array(point).min(2),
    zones: z.array(PhysicsZone).default([]),
    decorations: z.array(Decoration).default([]),
  })
  .superRefine((lvl, ctx) => {
    lvl.checkpoints.forEach((cp, i) => {
      if (cp.order !== i + 1) {
        ctx.addIssue({ code: 'custom', path: ['checkpoints', i, 'order'], message: 'checkpoint orders must be 1..n in array order' });
      }
    });
    const ids = [...lvl.movingPlatforms, ...lvl.hazards, ...lvl.checkpoints, ...lvl.zones].map((e) => e.id);
    const dup = ids.find((v, i) => ids.indexOf(v) !== i);
    if (dup) ctx.addIssue({ code: 'custom', path: [], message: `duplicate entity id ${dup}` });
    const inBounds = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x <= lvl.bounds.width && p.y <= lvl.bounds.height;
    if (!inBounds(lvl.spawn)) ctx.addIssue({ code: 'custom', path: ['spawn'], message: 'spawn outside bounds' });
    lvl.checkpoints.forEach((cp, i) => {
      if (!inBounds(cp.spawn)) ctx.addIssue({ code: 'custom', path: ['checkpoints', i, 'spawn'], message: 'spawn outside bounds' });
    });
  });

export type LevelInput = z.input<typeof LevelSchema>;
export type Level = z.output<typeof LevelSchema>;
export type Solid = Level['solids'][number];
export type MovingPlatform = Level['movingPlatforms'][number];
export type Hazard = Level['hazards'][number];
export type Checkpoint = Level['checkpoints'][number];
export type PhysicsZone = Level['zones'][number];

export function parseLevel(data: unknown): Level {
  return LevelSchema.parse(data);
}
