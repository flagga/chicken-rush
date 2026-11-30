import Phaser from 'phaser';
import { HIDE_HAIR, resolveItem, storeAdjust, type ChickenAssets, type ResolvedItem, type ResolvedLayer, type RigAnimation, type VisualLayer } from '@chicken-rush/protocol';
import { animTime, boneOrder, placeLayer, sampleTextures, sampleTrack, worldTransforms, type Vec, type WorldTransform } from './rig-math';

export const CHICKEN_ATLAS = 'chicken';
/** Texture key prefix for PNGs swapped in at runtime (asset preview); they win over atlas frames of the same name. */
export const OVERRIDE_PREFIX = 'rig-override:';

/** Gold of the Golden Chicken: feathers (masks) and the shine band over the whole art. */
const GOLD_DARK = Phaser.Display.Color.ValueToColor(0xe89a00);
const GOLD_LIGHT = Phaser.Display.Color.ValueToColor(0xffcf3a);
/** Warm glow over the unmasked art (outline, beak, legs) so the whole chicken looks golden, not only the feathers. */
const GOLD_WARM = 0xfff0c0;

/** Two colours multiplied channel by channel (a light colour over a feather colour). */
function multiply(a: number, b: number): number {
  const ch = (shift: number) => Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255) << shift;
  return ch(16) | ch(8) | ch(0);
}

export function preloadChickenAtlas(scene: Phaser.Scene): void {
  if (!scene.textures.exists(CHICKEN_ATLAS)) scene.load.atlas(CHICKEN_ATLAS, '/art/chicken/chicken.png', '/art/chicken/chicken.json');
}

export interface RigAppearance {
  /** Feather colour applied through the colour masks; null keeps the original artwork colours. */
  color: number | null;
  hair: string | null;
  items: string[];
}

export type LayerKind = 'part' | 'item' | 'hair';

/** One drawn image (+ optional colour mask); `def` points into the live asset data so edits apply immediately. */
export interface LayerView {
  key: string;
  kind: LayerKind;
  /** Part id, or item/hair id for equipment layers. */
  owner: string;
  image: Phaser.GameObjects.Image;
  mask: Phaser.GameObjects.Image | null;
  def: { texture: string; z: number; offset: Vec; rotation: number; scale: number };
  bone: string;
  /** Rotation centre in canvas px (bone/part pivot or attachment anchor). */
  anchor: () => Vec;
  hiddenByUser: boolean;
  /** Item layers: only drawn during these animations. */
  visibleIn?: string[];
  /** Item layers are resolved copies of their template; this writes edits back as the item's adjustment. */
  commit?: () => void;
}

/**
 * Modular cut-out chicken: separate PNG per body part on a shared canvas, hierarchical bone transforms, keyframe
 * animations, attachment points for equipment with free drawing order, colour masks for the feathers.
 * Pure data in, no game logic: callers choose the animation and the appearance.
 */
export class ChickenRig {
  /** Origin = the feet; children use canvas px relative to the feet, the container scales to world px. */
  readonly container: Phaser.GameObjects.Container;
  /** While true, the whole chicken is drawn solid white (hit flash). */
  whiteFlash = false;
  /** The Golden Chicken: the whole chicken tinted gold with a shine wandering across it. */
  golden = false;
  /** Light of the picture the chicken stands in (e.g. moonlight blue at night); null = daylight. */
  shade: number | null = null;
  private flashed = false;
  readonly debug: Phaser.GameObjects.Graphics;
  layers: LayerView[] = [];
  animationName = 'idle';
  elapsed = 0;
  /** Multiplies playback speed (running speed, preview slow motion). */
  speed = 1;
  timeScale = 1;
  paused = false;
  showPivots = false;
  showAttachments = false;
  showBones = false;
  private appearance: RigAppearance = { color: null, hair: null, items: [] };
  /** Resolved worn items (template + item data), refreshed on rebuild. */
  private worn: ResolvedItem[] = [];
  private readonly extraRotation = new Map<string, () => number>();
  private world = new Map<string, WorldTransform>();

  constructor(
    private readonly scene: Phaser.Scene,
    public assets: ChickenAssets,
  ) {
    this.container = scene.add.container(0, 0);
    this.debug = scene.add.graphics();
    this.applyScale();
    this.rebuild();
  }

  setAppearance(a: RigAppearance): void {
    this.appearance = { ...a, items: [...a.items] };
    this.rebuild();
  }

  get currentAppearance(): RigAppearance {
    return this.appearance;
  }

  /** Switches animation; looping animations keep running when asked again, one-shots restart only on `restart`. */
  play(name: string, restart = false): void {
    if (!this.assets.animations.animations[name]) return;
    if (name === this.animationName && !restart) return;
    this.animationName = name;
    this.elapsed = 0;
  }

  get animation(): RigAnimation | undefined {
    return this.assets.animations.animations[this.animationName];
  }

  /** True once a non-looping animation reached its end. */
  get finished(): boolean {
    const a = this.animation;
    return !!a && !a.loop && this.elapsed >= a.duration;
  }

  /** Recreates all images, e.g. after appearance or asset data changed. */
  rebuild(): void {
    for (const l of this.layers) {
      l.commit?.();
      l.image.destroy();
      l.mask?.destroy();
    }
    this.layers = [];
    this.extraRotation.clear();
    const rig = this.assets.rig;
    const pivotOf = (boneId: string) => rig.bones.find((b) => b.id === boneId)!.pivot;
    for (const part of rig.parts) {
      this.addLayer(`part:${part.id}`, 'part', part.id, part, part.bone, () => part.pivot ?? pivotOf(part.bone), part.mask ?? null);
    }
    const eq = this.assets.equipment;
    const hair = this.appearance.hair ? eq.hair[this.appearance.hair] : undefined;
    hair?.layers.forEach((layer: VisualLayer, i: number) => {
      const attachment = rig.attachments.find((a) => a.id === layer.attach);
      if (attachment) this.addLayer(`hair:${this.appearance.hair}:${i}`, 'hair', this.appearance.hair!, layer, attachment.bone, () => attachment.pivot, null, () => attachment.rotation);
    });
    this.worn = [];
    for (const itemId of this.appearance.items) {
      const item = resolveItem(eq, itemId);
      if (!item) continue;
      this.worn.push(item);
      item.layers.forEach((layer: ResolvedLayer) => {
        const attachment = rig.attachments.find((a) => a.id === layer.attach);
        // Optional template layers (straps, active state) only exist for items that ship a PNG for them.
        if (!attachment || (layer.optional && !this.has(layer.texture))) return;
        const key = `item:${itemId}:${layer.key}`;
        // The attachment's own rotation is added on top of the layer's rotation.
        this.addLayer(key, 'item', itemId, layer, attachment.bone, () => attachment.pivot, null, () => attachment.rotation);
        const view = this.layers[this.layers.length - 1]!;
        view.visibleIn = layer.visibleIn;
        view.commit = () => storeAdjust(eq, itemId, layer);
      });
    }
    this.sortLayers();
    this.update(0);
  }

  private addLayer(key: string, kind: LayerKind, owner: string, def: LayerView['def'], bone: string, anchor: () => Vec, mask: string | null, extraRotation?: () => number): void {
    const [texKey, frame] = this.resolve(def.texture);
    const image = this.scene.add.image(0, 0, texKey, frame);
    const maskImage = mask ? this.scene.add.image(0, 0, ...this.resolve(mask)).setBlendMode(Phaser.BlendModes.MULTIPLY) : null;
    if (extraRotation) this.extraRotation.set(key, extraRotation);
    this.layers.push({ key, kind, owner, image, mask: maskImage, def, bone, anchor, hiddenByUser: false });
  }

  /** True if a PNG with this name is loaded (atlas frame or preview replacement). */
  has(texture: string): boolean {
    return this.resolve(texture)[0] !== '__MISSING';
  }

  /** Atlas frame, unless a replacement PNG was loaded for this name. */
  resolve(texture: string): [string, string | undefined] {
    if (this.scene.textures.exists(OVERRIDE_PREFIX + texture)) return [OVERRIDE_PREFIX + texture, undefined];
    if (this.scene.textures.exists(CHICKEN_ATLAS) && this.scene.textures.get(CHICKEN_ATLAS).has(texture)) return [CHICKEN_ATLAS, texture];
    return ['__MISSING', undefined];
  }

  /** Re-applies the z order after edits (stable for equal z: parts before equipment). */
  sortLayers(): void {
    this.container.removeAll(false);
    const ordered = [...this.layers].sort((a, b) => a.def.z - b.def.z);
    for (const l of ordered) {
      this.container.add(l.image);
      if (l.mask) this.container.add(l.mask);
    }
    this.container.add(this.debug);
  }

  applyScale(): void {
    this.container.setScale(this.assets.rig.displayScale);
  }

  update(dt: number): void {
    const anim = this.animation;
    if (!this.paused) this.elapsed += dt * this.speed * this.timeScale;
    const t = anim ? animTime(anim, this.elapsed) : 0;
    const rig = this.assets.rig;
    const tracks = anim?.bones ?? {};
    this.world = worldTransforms(rig, (id) => sampleTrack(tracks[id], t), boneOrder(rig));
    const swaps = anim ? sampleTextures(anim, t) : {};

    const hairItem = this.appearance.hair ? this.assets.equipment.hair[this.appearance.hair] : undefined;
    const hidden = new Set([...(hairItem?.hides ?? []), ...this.worn.flatMap((x) => x.hides)]);
    // Worn items may swap a body part's PNG (legs template); animation swaps (eyes) still win.
    const replaced = new Map<string, { texture: string; mask?: string }>();
    for (const item of this.worn) {
      for (const r of item.replaces) {
        if (r.visibleIn && !r.visibleIn.includes(this.animationName)) continue;
        if (r.optional && !this.has(r.texture)) continue;
        replaced.set(r.part, { texture: r.texture, mask: r.mask && this.has(r.mask) ? r.mask : undefined });
      }
    }
    const { width, height } = rig.canvas;

    for (const l of this.layers) {
      const bone = rig.bones.find((b) => b.id === l.bone);
      const world = this.world.get(l.bone);
      if (!bone || !world) continue;
      const partDef = l.kind === 'part' ? rig.parts.find((p) => p.id === l.owner) : undefined;
      const visible =
        !l.hiddenByUser &&
        (l.kind === 'part'
          ? !hidden.has(l.owner) && (partDef?.visible ?? true)
          : l.kind === 'hair'
            ? !hidden.has(HIDE_HAIR)
            : !l.visibleIn || l.visibleIn.includes(this.animationName));
      const replacement = l.kind === 'part' ? replaced.get(l.owner) : undefined;
      const texture = (l.kind === 'part' && (swaps[l.owner] ?? replacement?.texture)) || l.def.texture;
      const [key, frame] = this.resolve(texture);
      if (l.image.texture.key !== key || l.image.frame.name !== (frame ?? '__BASE')) l.image.setTexture(key, frame);
      const anchor = l.anchor();
      const extra = this.extraRotation.get(l.key)?.() ?? 0;
      const placed = placeLayer(world, bone.pivot, anchor, { offset: l.def.offset, rotation: l.def.rotation + extra, scale: l.def.scale });
      for (const img of [l.image, l.mask]) {
        if (!img) continue;
        img.setOrigin(anchor.x / width, anchor.y / height);
        img.setPosition(placed.x, placed.y).setRotation(placed.rotation).setScale(placed.scaleX, placed.scaleY);
        img.setVisible(visible);
      }
      if (l.mask) {
        // A replaced part brings its own mask, or none: the original mask would not fit the new artwork.
        const partMask = rig.parts.find((p) => p.id === l.owner)?.mask;
        const maskTexture = replacement ? replacement.mask : partMask;
        if (maskTexture) {
          const [mk, mf] = this.resolve(maskTexture);
          if (l.mask.texture.key !== mk || l.mask.frame.name !== (mf ?? '__BASE')) l.mask.setTexture(mk, mf);
        }
        l.mask.setVisible(visible && this.appearance.color !== null && !!maskTexture);
        if (this.appearance.color !== null) l.mask.setTint(this.appearance.color);
        l.mask.setAlpha(1).setBlendMode(Phaser.BlendModes.MULTIPLY);
      }
      // Hit flash: everything solid white for a moment, then back to the normal colours.
      if (this.whiteFlash) {
        l.image.setTintFill(0xffffff);
        l.mask?.setTintFill(0xffffff);
      } else if (this.golden) {
        // Gold feathers through the colour masks; a band of light runs across the body from back to front.
        const shine = 0.5 + 0.5 * Math.sin(this.scene.time.now / 260 - l.image.x / 90);
        const light = Phaser.Display.Color.Interpolate.ColorWithColor(GOLD_DARK, GOLD_LIGHT, 1, shine);
        l.image.setTint(GOLD_WARM);
        // Painted over (normal blend) rather than multiplied: multiplied onto the light grey art, gold turns olive. The
        // art's own shading shows through the slightly transparent fill.
        l.mask?.setVisible(l.image.visible).setBlendMode(Phaser.BlendModes.NORMAL).setTintFill(Phaser.Display.Color.GetColor(light.r, light.g, light.b)).setAlpha(0.8);
      } else if (this.shade !== null) {
        l.image.setTint(this.shade);
        if (l.mask && this.appearance.color !== null) l.mask.setTint(multiply(this.appearance.color, this.shade));
      } else if (this.flashed) l.image.clearTint();
    }
    this.flashed = this.whiteFlash || this.golden || this.shade !== null;
    this.drawDebug();
  }

  /** Hit flash: the whole chicken solid white right now (not only from the next update, which a hitstop delays). */
  flash(on: boolean): void {
    this.whiteFlash = on;
    for (const l of this.layers) {
      if (on) {
        l.image.setTintFill(0xffffff);
        l.mask?.setTintFill(0xffffff);
      } else {
        l.image.clearTint();
        if (this.appearance.color !== null) l.mask?.setTint(this.appearance.color);
      }
    }
    this.flashed = on;
  }

  /** Bone/attachment world position in container (canvas, feet-relative) coordinates, for the preview overlays. */
  anchorWorld(boneId: string, anchor: Vec): Vec {
    const bone = this.assets.rig.bones.find((b) => b.id === boneId)!;
    const p = placeLayer(this.world.get(boneId)!, bone.pivot, anchor, { offset: { x: 0, y: 0 }, rotation: 0, scale: 1 });
    return { x: p.x, y: p.y };
  }

  private drawDebug(): void {
    const g = this.debug.clear();
    if (!this.showPivots && !this.showAttachments && !this.showBones) return;
    const rig = this.assets.rig;
    // Overlay sizes in screen px, independent of the zoom the container is drawn at.
    const unit = 1 / Math.abs(this.container.scaleX * (this.container.parentContainer?.scaleX ?? 1));
    const lw = 2 * unit;
    if (this.showBones) {
      g.lineStyle(lw * 1.5, 0x7c4dff, 0.9);
      for (const b of rig.bones) {
        if (!b.parent) continue;
        const a = this.world.get(b.parent)!;
        const c = this.world.get(b.id)!;
        g.lineBetween(a.x, a.y, c.x, c.y);
      }
    }
    if (this.showPivots) {
      for (const b of rig.bones) {
        const w = this.world.get(b.id)!;
        g.fillStyle(0xff1744, 1).fillCircle(w.x, w.y, 4 * unit);
      }
    }
    if (this.showAttachments) {
      for (const a of rig.attachments) {
        const p = this.anchorWorld(a.bone, a.pivot);
        const s = 6 * unit;
        g.lineStyle(lw, 0x00c853, 1).strokeRect(p.x - s, p.y - s, 2 * s, 2 * s).lineBetween(p.x - s * 1.6, p.y, p.x + s * 1.6, p.y).lineBetween(p.x, p.y - s * 1.6, p.x, p.y + s * 1.6);
      }
    }
  }

  destroy(): void {
    this.container.destroy();
  }
}
