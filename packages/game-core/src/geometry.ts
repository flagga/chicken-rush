import type { Motion } from '@chicken-rush/protocol';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Strict overlap: touching edges do not count, so standing on a floor never collides sideways with it. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return value;
}

/** Offset along a motion path at time t (seconds). Pure function of time, so client and server agree. */
export function motionOffset(motion: Motion, t: number): Point {
  const pts = motion.mode === 'loop' ? [...motion.path, motion.path[0]!] : motion.path;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    lengths.push(len);
    total += len;
  }
  if (total === 0) return { ...pts[0]! };

  const u = mod((t + motion.phase) / motion.period, 1);
  const s = motion.mode === 'pingpong' ? (u < 0.5 ? u * 2 : (1 - u) * 2) : u;
  let d = s * total;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (d <= len || i === lengths.length - 1) {
      const f = len === 0 ? 0 : Math.min(1, d / len);
      const a = pts[i]!;
      const b = pts[i + 1]!;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    d -= len;
  }
  return { ...pts[pts.length - 1]! };
}

export function movedRect(base: Rect, motion: Motion | undefined, t: number): Rect {
  if (!motion) return base;
  const o = motionOffset(motion, t);
  return { x: base.x + o.x, y: base.y + o.y, w: base.w, h: base.h };
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** Circle (centre, radius) against a rectangle: for round hazards, whose empty image corners must not hit. */
export function circleOverlapsRect(cx: number, cy: number, r: number, b: Rect): boolean {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
