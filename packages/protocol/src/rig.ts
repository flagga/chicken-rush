import { z } from 'zod';

/**
 * Data model of the modular chicken (see ASSET_SPEC.md). Three files, kept apart from game logic:
 *  - rig.json        bones (hierarchy + pivots), body parts, attachment points
 *  - animations.json keyframe animations per bone, optional texture swaps per part
 *  - equipment.json  one template per equipment slot (layers, attachment points, replaced parts, regions), the items
 *                    using them, and the hairstyles
 *
 * Convention: every part and item PNG is drawn on the same canvas (e.g. 512×512) in the rest pose. All coordinates
 * (pivots, offsets) are canvas pixels with the origin top-left and y pointing down; rotations in degrees, clockwise.
 */

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/);
const textureName = z.string().regex(/^[a-z0-9][a-z0-9_]*$/);
const vec = z.strictObject({ x: z.number(), y: z.number() });

export const ATTACHMENT_IDS = ['head', 'face', 'neck', 'body', 'back', 'tail', 'footFront', 'footBack'] as const;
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

/** Placeholder in template texture names, replaced by the item id: "item_{id}_tail" → "item_rocket_tail_tail". */
export const ITEM_ID_TOKEN = '{id}';
const texturePattern = z
  .string()
  .regex(/^[a-z0-9_{}]+$/)
  .refine((v) => v.includes(ITEM_ID_TOKEN), `texture pattern must contain ${ITEM_ID_TOKEN}`);

/** Area of the canvas the artwork of a template layer must stay inside (canvas px), so all variants fit alike. */
const Region = z.strictObject({ x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive() });
export type Region = z.output<typeof Region>;

const TemplateLayer = z.strictObject({
  key: id,
  texture: texturePattern,
  attach: AttachmentId,
  z: z.number(),
  offset: vec.default({ x: 0, y: 0 }),
  rotation: z.number().default(0),
  scale: z.number().positive().default(1),
  /** Optional layers are skipped when an item has no PNG for them (e.g. backpack straps). */
  optional: z.boolean().default(false),
  /** Only drawn while one of these animations plays (e.g. the opened glider while gliding). */
  visibleIn: z.array(id).optional(),
  region: Region.optional(),
});

/** Swaps the PNG of a body part while worn; the part keeps its bone, pivot and drawing order (legs, feet). */
const TemplateReplacement = z.strictObject({
  part: id,
  texture: texturePattern,
  /** Feather colour mask for the replacement (optional per item); without one the part shows its own colours. */
  mask: texturePattern.optional(),
  optional: z.boolean().default(false),
  region: Region.optional(),
});

/**
 * One fixed shape per equipment slot. Every item of the slot uses the same layers, attachment points and regions,
 * so new variants only need new PNGs, never new positioning.
 */
const Template = z.strictObject({
  label: z.string().min(1),
  layers: z.array(TemplateLayer).default([]),
  replaces: z.array(TemplateReplacement).default([]),
  /** Hidden while worn: part ids (e.g. "comb") or "hair" for every hairstyle layer (helmets). */
  hides: z.array(id).default([]),
});
export type EquipmentTemplate = z.output<typeof Template>;

/** Per-item fine tuning of a template layer; meant for small corrections only. */
const LayerAdjust = z.strictObject({
  offset: vec.optional(),
  rotation: z.number().optional(),
  scale: z.number().positive().optional(),
  z: z.number().optional(),
  visibleIn: z.array(id).optional(),
  /** Use this layer's texture as a state-dependent replacement for a template part. */
  replacePart: id.optional(),
});
export type LayerAdjust = z.output<typeof LayerAdjust>;

const ItemVisual = z.strictObject({
  template: id,
  /** Keyed by template layer key. */
  adjust: z.record(id, LayerAdjust).default({}),
  /** Hidden in addition to the template's list (e.g. glasses with opaque lenses hide the eyes). */
  hides: z.array(id).default([]),
});
export type ItemVisual = z.output<typeof ItemVisual>;

const HairVisual = z.strictObject({
  layers: z.array(Layer),
  hides: z.array(id).default([]),
});
export type HairVisual = z.output<typeof HairVisual>;

export const EquipmentVisualsSchema = z.strictObject({
  $schema: z.string().optional(),
  version: z.int().positive(),
  templates: z.record(id, Template),
  items: z.record(id, ItemVisual),
  hair: z.record(id, HairVisual),
});
export type EquipmentVisuals = z.output<typeof EquipmentVisualsSchema>;
export type EquipmentVisualsInput = z.input<typeof EquipmentVisualsSchema>;

/** A template layer with the item's texture name and adjustments applied. */
export interface ResolvedLayer extends VisualLayer {
  key: string;
  optional: boolean;
  visibleIn?: string[];
  region?: Region;
}
export interface ResolvedReplacement {
  part: string;
  texture: string;
  mask?: string;
  optional: boolean;
  region?: Region;
  visibleIn?: string[];
}
export interface ResolvedItem {
  layers: ResolvedLayer[];
  replaces: ResolvedReplacement[];
  hides: string[];
}

export const itemTexture = (pattern: string, itemId: string): string => pattern.split(ITEM_ID_TOKEN).join(itemId);

/** Expands an item into concrete layers and part replacements (fresh objects; edits do not touch the data). */
export function resolveItem(eq: EquipmentVisuals, itemId: string): ResolvedItem | undefined {
  const item = eq.items[itemId];
  const tpl = item && eq.templates[item.template];
  if (!item || !tpl) return undefined;
  const layers: ResolvedLayer[] = [];
  const replaces: ResolvedReplacement[] = tpl.replaces.map((r) => ({
    part: r.part,
    texture: itemTexture(r.texture, itemId),
    mask: r.mask && itemTexture(r.mask, itemId),
    optional: r.optional,
    region: r.region,
  }));
  for (const l of tpl.layers) {
    const a = item.adjust[l.key] ?? {};
    const texture = itemTexture(l.texture, itemId);
    const visibleIn = a.visibleIn ?? l.visibleIn;
    if (a.replacePart) {
      const replacement = tpl.replaces.find((r) => r.part === a.replacePart);
      replaces.push({
        part: a.replacePart,
        texture,
        mask: replacement?.mask ? texture + '_mask' : undefined,
        optional: l.optional,
        region: replacement?.region,
        visibleIn,
      });
      continue;
    }
    layers.push({
      key: l.key,
      texture,
      attach: l.attach,
      z: a.z ?? l.z,
      offset: { ...(a.offset ?? l.offset) },
      rotation: a.rotation ?? l.rotation,
      scale: a.scale ?? l.scale,
      optional: l.optional,
      visibleIn,
      region: l.region,
    });
  }
  return {
    layers,
    replaces,
    hides: [...new Set([...tpl.hides, ...item.hides])],
  };
}

/**
 * Stores an edited resolved layer back as the item's adjustment (only what differs from the template), so the
 * asset preview can tune single items without changing the shared template.
 */
export function storeAdjust(eq: EquipmentVisuals, itemId: string, layer: ResolvedLayer): void {
  const item = eq.items[itemId];
  const tl = item && eq.templates[item.template]?.layers.find((l) => l.key === layer.key);
  if (!item || !tl) return;
  const a: LayerAdjust = {};
  if (layer.offset.x !== tl.offset.x || layer.offset.y !== tl.offset.y) a.offset = { ...layer.offset };
  if (layer.rotation !== tl.rotation) a.rotation = layer.rotation;
  if (layer.scale !== tl.scale) a.scale = layer.scale;
  if (layer.z !== tl.z) a.z = layer.z;
  const prev = item.adjust[layer.key];
  if (prev?.visibleIn) a.visibleIn = prev.visibleIn;
  if (prev?.replacePart) a.replacePart = prev.replacePart;
  if (Object.keys(a).length) item.adjust[layer.key] = a;
  else delete item.adjust[layer.key];
}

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

  const checkHides = (where: string, hides: string[]) =>
    hides.forEach((h) => {
      if (h !== HIDE_HAIR && !parts.has(h)) issues.push(`${where}: hides unknown part ${h}`);
    });
  const animations = new Set(Object.keys(a.animations.animations));
  for (const [tplId, tpl] of Object.entries(a.equipment.templates)) {
    dup(tpl.layers.map((l) => l.key), `layer key in template ${tplId}`);
    for (const l of tpl.layers) l.visibleIn?.forEach((n) => animations.has(n) || issues.push(`template ${tplId}.${l.key}: unknown animation ${n}`));
    for (const r of tpl.replaces) {
      if (!parts.has(r.part)) issues.push(`template ${tplId}: replaces unknown part ${r.part}`);
      else if (r.mask && !a.rig.parts.find((p) => p.id === r.part)?.mask) issues.push(`template ${tplId}: part ${r.part} has no colour mask to replace`);
    }
    checkHides(`template ${tplId}`, tpl.hides);
  }
  for (const [itemId, item] of Object.entries(a.equipment.items)) {
    const tpl = a.equipment.templates[item.template];
    if (!tpl) {
      issues.push(`items.${itemId}: unknown template ${item.template}`);
      continue;
    }
    for (const [key, adj] of Object.entries(item.adjust)) {
      if (!tpl.layers.some((l) => l.key === key)) issues.push(`items.${itemId}: adjust for unknown layer ${key}`);
      if (adj.replacePart && !tpl.replaces.some((r) => r.part === adj.replacePart)) {
        issues.push(`items.${itemId}.${key}: no template replacement for ${adj.replacePart}`);
      }
      adj.visibleIn?.forEach((n) => animations.has(n) || issues.push(`items.${itemId}.${key}: unknown animation ${n}`));
    }
    checkHides(`items.${itemId}`, item.hides);
    const r = resolveItem(a.equipment, itemId)!;
    for (const x of [...r.layers, ...r.replaces]) if (!x.optional) tex(x.texture, `items.${itemId}`);
  }
  for (const [hairId, hair] of Object.entries(a.equipment.hair)) {
    hair.layers.forEach((l, i) => tex(l.texture, `hair.${hairId}.layers[${i}]`));
    checkHides(`hair.${hairId}`, hair.hides);
  }
  return issues;
}

/**
 * Every texture name the asset files reference (for the atlas build and the asset checklist); `optional` lists
 * template textures an item may leave out.
 */
export function referencedTextures(a: ChickenAssets): Set<string> {
  return new Set(textureList(a).filter((t) => !t.optional).map((t) => t.name));
}

export function textureList(a: ChickenAssets): Array<{ name: string; optional: boolean; region?: Region; owner: string }> {
  const list: Array<{ name: string; optional: boolean; region?: Region; owner: string }> = [];
  for (const p of a.rig.parts) {
    list.push({ name: p.texture, optional: false, owner: `part ${p.id}` });
    if (p.mask) list.push({ name: p.mask, optional: false, owner: `part ${p.id}` });
  }
  for (const [n, anim] of Object.entries(a.animations.animations)) for (const keys of Object.values(anim.textures)) keys.forEach((k) => list.push({ name: k.texture, optional: false, owner: `animation ${n}` }));
  for (const itemId of Object.keys(a.equipment.items)) {
    const r = resolveItem(a.equipment, itemId);
    for (const x of [...(r?.layers ?? []), ...(r?.replaces ?? [])]) list.push({ name: x.texture, optional: x.optional, region: x.region, owner: `item ${itemId}` });
    for (const x of r?.replaces ?? []) if (x.mask) list.push({ name: x.mask, optional: true, region: x.region, owner: `item ${itemId}` });
  }
  for (const [hairId, hair] of Object.entries(a.equipment.hair)) hair.layers.forEach((l) => list.push({ name: l.texture, optional: false, owner: `hair ${hairId}` }));
  const seen = new Set<string>();
  return list.filter((t) => !seen.has(t.name) && seen.add(t.name));
}

export function parseChickenAssets(rig: unknown, animations: unknown, equipment: unknown): ChickenAssets {
  return { rig: RigSchema.parse(rig), animations: AnimationSetSchema.parse(animations), equipment: EquipmentVisualsSchema.parse(equipment) };
}
