import type { AnimKey, AnimTrack, Rig, RigAnimation } from '@chicken-rush/protocol';

/** Animated deltas on top of the rest pose (canvas px, degrees, scale factors). */
export interface BonePose {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

/** Bone transform relative to the feet point, in canvas px; rotation in radians. */
export interface WorldTransform {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export interface Vec {
  x: number;
  y: number;
}

const EASE: Record<AnimKey['ease'], (t: number) => number> = {
  linear: (t) => t,
  sineInOut: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  quadIn: (t) => t * t,
  quadOut: (t) => 1 - (1 - t) * (1 - t),
  backOut: (t) => {
    const c1 = 1.70158;
    return 1 + (c1 + 1) * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
};

/** Value of a keyframe track at time t: holds before the first / after the last key, eases into each next key. */
export function sampleKeys(keys: readonly AnimKey[], t: number): number {
  if (t <= keys[0]!.t) return keys[0]!.v;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (t <= b.t) {
      const a = keys[i - 1]!;
      const f = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
      return a.v + (b.v - a.v) * EASE[b.ease](f);
    }
  }
  return keys[keys.length - 1]!.v;
}

export function sampleTrack(track: AnimTrack | undefined, t: number): BonePose {
  return {
    x: track?.x ? sampleKeys(track.x, t) : 0,
    y: track?.y ? sampleKeys(track.y, t) : 0,
    rotation: track?.rotation ? sampleKeys(track.rotation, t) : 0,
    scaleX: track?.scaleX ? sampleKeys(track.scaleX, t) : 1,
    scaleY: track?.scaleY ? sampleKeys(track.scaleY, t) : 1,
  };
}

/** Animation-local time: wraps for loops, clamps one-shots. */
export function animTime(anim: RigAnimation, elapsed: number): number {
  return anim.loop ? ((elapsed % anim.duration) + anim.duration) % anim.duration : Math.min(elapsed, anim.duration);
}

/** Texture per part at time t (step function), only for parts the animation swaps. */
export function sampleTextures(anim: RigAnimation, t: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [part, keys] of Object.entries(anim.textures)) {
    let tex = keys[0]!.texture;
    for (const k of keys) if (k.t <= t) tex = k.texture;
    out[part] = tex;
  }
  return out;
}

function rotate(x: number, y: number, r: number): Vec {
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Bones ordered so that every parent comes before its children. */
export function boneOrder(rig: Rig): Rig['bones'] {
  const byId = new Map(rig.bones.map((b) => [b.id, b]));
  const depth = (id: string): number => {
    const b = byId.get(id)!;
    return b.parent ? depth(b.parent) + 1 : 0;
  };
  return [...rig.bones].sort((a, b) => depth(a.id) - depth(b.id));
}

/**
 * Hierarchical transforms: each bone sits at its rest offset from the parent's pivot (plus animated offset),
 * rotated and scaled by the parent's world transform; rotations and scales accumulate down the chain.
 */
export function worldTransforms(rig: Rig, pose: (boneId: string) => BonePose, order = boneOrder(rig)): Map<string, WorldTransform> {
  const out = new Map<string, WorldTransform>();
  const byId = new Map(rig.bones.map((b) => [b.id, b]));
  for (const bone of order) {
    const p = pose(bone.id);
    const parent = bone.parent ? out.get(bone.parent)! : { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
    const parentPivot = bone.parent ? byId.get(bone.parent)!.pivot : rig.feet;
    const lx = (bone.pivot.x - parentPivot.x + p.x) * parent.scaleX;
    const ly = (bone.pivot.y - parentPivot.y + p.y) * parent.scaleY;
    const r = rotate(lx, ly, parent.rotation);
    out.set(bone.id, {
      x: parent.x + r.x,
      y: parent.y + r.y,
      rotation: parent.rotation + (p.rotation * Math.PI) / 180,
      scaleX: parent.scaleX * p.scaleX,
      scaleY: parent.scaleY * p.scaleY,
    });
  }
  return out;
}

/**
 * Placement of an image whose rotation centre is `anchor` (canvas px) and which hangs on a bone with rest pivot
 * `bonePivot`. Offsets are applied in the bone's rotated space, so attached items follow every motion.
 */
export function placeLayer(world: WorldTransform, bonePivot: Vec, anchor: Vec, local: { offset: Vec; rotation: number; scale: number }): WorldTransform {
  const lx = (anchor.x - bonePivot.x + local.offset.x) * world.scaleX;
  const ly = (anchor.y - bonePivot.y + local.offset.y) * world.scaleY;
  const r = rotate(lx, ly, world.rotation);
  return {
    x: world.x + r.x,
    y: world.y + r.y,
    rotation: world.rotation + (local.rotation * Math.PI) / 180,
    scaleX: world.scaleX * local.scale,
    scaleY: world.scaleY * local.scale,
  };
}
