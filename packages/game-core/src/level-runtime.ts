import type { Level, Solid } from '@chicken-rush/protocol';
import type { Point } from './geometry.ts';

/** Level plus precomputed lookup data used every tick. */
export interface CompiledLevel {
  level: Level;
  fullSolids: Solid[];
  oneWaySolids: Solid[];
  /** Cumulative distance at each progressPath vertex. */
  pathCumulative: number[];
  pathLength: number;
  spawnProgress: number;
  /** Progress value at each checkpoint's spawn point (same index as level.checkpoints). */
  checkpointProgress: number[];
}

export function compileLevel(level: Level): CompiledLevel {
  const cum = [0];
  for (let i = 1; i < level.progressPath.length; i++) {
    const a = level.progressPath[i - 1]!;
    const b = level.progressPath[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const compiled: CompiledLevel = {
    level,
    fullSolids: level.solids.filter((s) => !s.oneWay),
    oneWaySolids: level.solids.filter((s) => s.oneWay),
    pathCumulative: cum,
    pathLength: cum[cum.length - 1]!,
    spawnProgress: 0,
    checkpointProgress: [],
  };
  compiled.spawnProgress = projectProgress(compiled, level.spawn, 0, Infinity);
  let hint = compiled.spawnProgress;
  compiled.checkpointProgress = level.checkpoints.map((cp) => (hint = projectProgress(compiled, cp.spawn, hint, Infinity)));
  return compiled;
}

/**
 * Distance along the progress path closest to `p`. Only segments within `window` of `hint`
 * are considered, so zig-zag sections cannot make progress jump between distant parts of the path.
 */
export function projectProgress(level: CompiledLevel, p: Point, hint: number, window = 400): number {
  const path = level.level.progressPath;
  const cum = level.pathCumulative;
  let best = hint;
  let bestDist = Infinity;
  for (let i = 1; i < path.length; i++) {
    const start = cum[i - 1]!;
    const end = cum[i]!;
    if (end < hint - window || start > hint + window) continue;
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = end - start;
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)));
    const dist = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = start + len * t;
    }
  }
  return best;
}
