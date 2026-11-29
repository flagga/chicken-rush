import { z } from 'zod';

/**
 * Data model of the modular chicken (see ASSET_SPEC.md). Three files, kept apart from game logic:
 *  - rig.json        bones (hierarchy + pivots), body parts, attachment points
 *  - animations.json keyframe animations per bone, optional texture swaps per part
 *  - equipment.json  which PNG layers every item, cosmetic and hairstyle adds, where they attach, what they hide
 *
 * Convention: every part and item PNG is drawn on the same canvas (e.g. 512×512) in the rest pose. All coordinates
 * (pivots, offsets) are canvas pixels with the origin top-left and y pointing down; rotations in degrees, clockwise.
 */

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/);
const textureName = z.string().regex(/^[a-z0-9][a-z0-9_]*$/);
const vec = z.strictObject({ x: z.number(), y: z.number() });

export const ATTACHMENT_IDS = ['head', 'face', 'neck', 'body', 'back', 'wingFront', 'wingBack', 'footFront', 'footBack'] as const;
export const AttachmentId = z.enum(ATTACHMENT_IDS);
export type AttachmentId = z.infer<typeof AttachmentId>;

/** Keyword in `hides` that hides all hairstyle layers (in addition to part ids). */
export const HIDE_HAIR = 'hair';

export const REQUIRED_ANIMATIONS = ['idle', 'run', 'jump', 'fall', 'hit', 'celebrate'] as const;

const Bone = z.strictObject({
  id,
  parent: id.nullable(),
  /** Rotation centre in the rest pose (canvas px). */
  pivot: vec,
});

const Part = z.strictObject({
  id,
  bone: id,
  texture: textureName,
  /** Optional colour mask (white where feathers are) for the player's feather colour; multiplied over the part. */
  mask: textureName.optional(),
  /** Drawing order across the whole chicken (higher = in front). */
  z: z.number(),
  offset: vec.default({ x: 0, y: 0 }),
  rotation: z.number().default(0),
  scale: z.number().positive().default(1),
  /** Own rotation centre if it differs from the bone's pivot (canvas px). */
  pivot: vec.optional(),
  visible: z.boolean().default(true),
});

const Attachment = z.strictObject({
  id: AttachmentId,
  bone: id,
  /** Anchor in the rest pose (canvas px); items rotate around it. */
  pivot: vec,
  rotation: z.number().default(0),
});

export const RigSchema = z.strictObject({
  $schema: z.string().optional(),
  version: z.int().positive(),
  canvas: z.strictObject({ width: z.int().positive(), height: z.int().positive() }),
  /** Canvas point that stands on the ground: bottom centre of the physics collider. */
  feet: vec,
  /** World px per canvas px. */
  displayScale: z.number().positive(),
  bones: z.array(Bone).min(1),
  parts: z.array(Part).min(1),
  attachments: z.array(Attachment),
});
export type Rig = z.output<typeof RigSchema>;
export type RigInput = z.input<typeof RigSchema>;
export type RigPart = Rig['parts'][number];
export type RigBone = Rig['bones'][number];
export type RigAttachment = Rig['attachments'][number];

export const EASINGS = ['linear', 'sineInOut', 'quadIn', 'quadOut', 'backOut'] as const;
const Key = z.strictObject({ t: z.number().min(0), v: z.number(), ease: z.enum(EASINGS).default('sineInOut') });
const Track = z.strictObject({
  rotation: z.array(Key).min(1).optional(),
  x: z.array(Key).min(1).optional(),
  y: z.array(Key).min(1).optional(),
  scaleX: z.array(Key).min(1).optional(),
  scaleY: z.array(Key).min(1).optional(),
});
export type AnimKey = z.output<typeof Key>;
export type AnimTrack = z.output<typeof Track>;

const Animation = z.strictObject({
  /** Seconds for one cycle. */
  duration: z.number().positive(),
  loop: z.boolean(),
  /** Playback speed follows the running speed (run cycle). */
  speedFromVelocity: z.boolean().default(false),
  bones: z.record(id, Track),
  /** Texture swaps, e.g. closed eyes when hit: part id → [{ t, texture }]. */
  textures: z.record(id, z.array(z.strictObject({ t: z.number().min(0), texture: textureName })).min(1)).default({}),
});
export type RigAnimation = z.output<typeof Animation>;

export const AnimationSetSchema = z.strictObject({
  $schema: z.string().optional(),
  version: z.int().positive(),
  animations: z.record(id, Animation),
});
export type AnimationSet = z.output<typeof AnimationSetSchema>;
export type AnimationSetInput = z.input<typeof AnimationSetSchema>;

const Layer = z.strictObject({
  texture: textureName,
  attach: AttachmentId,
  z: z.number(),
  offset: vec.default({ x: 0, y: 0 }),
  rotation: z.number().default(0),
  scale: z.number().positive().default(1),
});
export type VisualLayer = z.output<typeof Layer>;

const VisualItem = z.strictObject({
  layers: z.array(Layer).min(1),
  /** Hidden while worn: part ids (e.g. "comb") or "hair" for every hairstyle layer (helmets). */
  hides: z.array(id).default([]),
});
export type VisualItem = z.output<typeof VisualItem>;

export const EquipmentVisualsSchema = z.strictObject({
  $schema: z.string().optional(),
  version: z.int().positive(),
  items: z.record(id, VisualItem),
  cosmetics: z.record(id, VisualItem),
  hair: z.record(id, VisualItem.extend({ layers: z.array(Layer) })),
});
export type EquipmentVisuals = z.output<typeof EquipmentVisualsSchema>;
export type EquipmentVisualsInput = z.input<typeof EquipmentVisualsSchema>;

export interface ChickenAssets {
  rig: Rig;
  animations: AnimationSet;
  equipment: EquipmentVisuals;
}

/**
 * Cross-file checks the schemas cannot express: references between bones, parts, attachments and animations,
 * no cycles, all required animations, and (optionally) that every referenced texture exists.
 */
export function validateChickenAssets(a: ChickenAssets, textures?: ReadonlySet<string>): string[] {
  const issues: string[] = [];
  const bones = new Map(a.rig.bones.map((b) => [b.id, b]));
  const parts = new Set(a.rig.parts.map((p) => p.id));
  const attachments = new Set(a.rig.attachments.map((x) => x.id));
  const dup = (list: string[], what: string) => list.filter((v, i) => list.indexOf(v) !== i).forEach((v) => issues.push(`duplicate ${what} ${v}`));
  dup(a.rig.bones.map((b) => b.id), 'bone');
  dup(a.rig.parts.map((p) => p.id), 'part');
  dup(a.rig.attachments.map((x) => x.id), 'attachment');

  if (a.rig.bones.filter((b) => b.parent === null).length !== 1) issues.push('exactly one root bone (parent null) required');
  for (const b of a.rig.bones) {
    if (b.parent !== null && !bones.has(b.parent)) issues.push(`bone ${b.id}: unknown parent ${b.parent}`);
    const seen = new Set<string>();
    for (let cur: RigBone | undefined = b; cur; cur = cur.parent ? bones.get(cur.parent) : undefined) {
      if (seen.has(cur.id)) {
        issues.push(`bone ${b.id}: cycle in hierarchy`);
        break;
      }
      seen.add(cur.id);
    }
  }
  const tex = (name: string, where: string) => {
    if (textures && !textures.has(name)) issues.push(`${where}: texture ${name}.png missing`);
  };
  for (const p of a.rig.parts) {
    if (!bones.has(p.bone)) issues.push(`part ${p.id}: unknown bone ${p.bone}`);
    tex(p.texture, `part ${p.id}`);
    if (p.mask) tex(p.mask, `part ${p.id} mask`);
  }
  for (const x of a.rig.attachments) if (!bones.has(x.bone)) issues.push(`attachment ${x.id}: unknown bone ${x.bone}`);
  for (const x of ATTACHMENT_IDS) if (!attachments.has(x)) issues.push(`attachment ${x} missing in rig`);

  for (const name of REQUIRED_ANIMATIONS) if (!a.animations.animations[name]) issues.push(`animation ${name} missing`);
  for (const [name, anim] of Object.entries(a.animations.animations)) {
    for (const [bone, track] of Object.entries(anim.bones)) {
      if (!bones.has(bone)) issues.push(`animation ${name}: unknown bone ${bone}`);
      for (const [channel, keys] of Object.entries(track)) {
        if (keys?.some((k, i) => i > 0 && k.t < keys[i - 1]!.t)) issues.push(`animation ${name}.${bone}.${channel}: keys not sorted by t`);
        if (keys?.some((k) => k.t > anim.duration)) issues.push(`animation ${name}.${bone}.${channel}: key after duration`);
      }
    }
    for (const [part, keys] of Object.entries(anim.textures)) {
      if (!parts.has(part)) issues.push(`animation ${name}: unknown part ${part}`);
      keys.forEach((k) => tex(k.texture, `animation ${name}.${part}`));
    }
  }

  for (const [group, entries] of Object.entries({ items: a.equipment.items, cosmetics: a.equipment.cosmetics, hair: a.equipment.hair })) {
    for (const [itemId, item] of Object.entries(entries)) {
      item.layers.forEach((l, i) => tex(l.texture, `${group}.${itemId}.layers[${i}]`));
      item.hides.forEach((h) => {
        if (h !== HIDE_HAIR && !parts.has(h)) issues.push(`${group}.${itemId}: hides unknown part ${h}`);
      });
    }
  }
  return issues;
}

/** Every texture name the asset files reference (for the atlas build and the asset checklist). */
export function referencedTextures(a: ChickenAssets): Set<string> {
  const names = new Set<string>();
  for (const p of a.rig.parts) {
    names.add(p.texture);
    if (p.mask) names.add(p.mask);
  }
  for (const anim of Object.values(a.animations.animations)) for (const keys of Object.values(anim.textures)) keys.forEach((k) => names.add(k.texture));
  for (const group of [a.equipment.items, a.equipment.cosmetics, a.equipment.hair]) for (const item of Object.values(group)) item.layers.forEach((l) => names.add(l.texture));
  return names;
}

export function parseChickenAssets(rig: unknown, animations: unknown, equipment: unknown): ChickenAssets {
  return { rig: RigSchema.parse(rig), animations: AnimationSetSchema.parse(animations), equipment: EquipmentVisualsSchema.parse(equipment) };
}
