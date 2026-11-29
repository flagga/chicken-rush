import Phaser from 'phaser';
import type { ChickenAssets } from '@chicken-rush/protocol';
import { ChickenRig, OVERRIDE_PREFIX, preloadChickenAtlas, type LayerView } from './ChickenRig';

export type DragMode = 'offset' | 'pivot';

export interface LabOverlays {
  canvasFrame: boolean;
  collider: boolean;
  pivots: boolean;
  attachments: boolean;
  bones: boolean;
}

/**
 * Asset preview stage: one rig at a large zoom on a neutral background, with optional overlays (canvas frame,
 * physics collider, pivots, attachment points, bones) and mouse dragging of the selected layer or its pivot.
 */
export class AssetLabScene extends Phaser.Scene {
  rig!: ChickenRig;
  private assets!: ChickenAssets;
  private collider!: { width: number; height: number; worldScale: number };
  private overlay!: Phaser.GameObjects.Graphics;
  private selection!: Phaser.GameObjects.Graphics;
  zoom = 1;
  overlays: LabOverlays = { canvasFrame: true, collider: true, pivots: true, attachments: true, bones: false };
  /** Selected layer by key, so the selection survives rig rebuilds. */
  selectedKey: string | null = null;
  dragMode: DragMode = 'offset';
  onEdited: () => void = () => {};
  onReady: () => void = () => {};

  constructor() {
    super('asset-lab');
  }

  init(data: { assets: ChickenAssets; collider: { width: number; height: number }; onReady?: (scene: AssetLabScene) => void }): void {
    this.assets = data.assets;
    if (data.onReady) this.onReady = () => data.onReady!(this);
    this.collider = { ...data.collider, worldScale: data.assets.rig.displayScale };
  }

  preload(): void {
    preloadChickenAtlas(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#eef6fb');
    this.overlay = this.add.graphics().setDepth(1);
    this.rig = new ChickenRig(this, this.assets);
    this.rig.container.setDepth(2);
    this.selection = this.add.graphics().setDepth(3);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drag(p));
    this.layout();
    this.onReady();
  }

  /** Swaps the whole asset data set (JSON import / reset) and rebuilds the rig. */
  setAssets(assets: ChickenAssets): void {
    this.assets = assets;
    this.rig.assets = assets;
    this.rig.rebuild();
  }

  /** Keeps the rig's feet near the bottom centre; the container scale is the zoom (1 = canvas px). */
  layout(): void {
    const { width, height } = this.scale;
    this.rig.container.setPosition(width / 2, height - 60).setScale(this.zoom);
  }

  /** Replaces (or adds) a texture for preview only; the rig picks it up on the next rebuild. */
  replaceTexture(name: string, image: HTMLImageElement): void {
    const key = OVERRIDE_PREFIX + name;
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addImage(key, image);
    this.rig.rebuild();
  }

  clearOverrides(): void {
    for (const key of this.textures.getTextureKeys()) if (key.startsWith(OVERRIDE_PREFIX)) this.textures.remove(key);
    this.rig.rebuild();
  }

  override update(_t: number, deltaMs: number): void {
    this.rig.showPivots = this.overlays.pivots;
    this.rig.showAttachments = this.overlays.attachments;
    this.rig.showBones = this.overlays.bones;
    this.rig.update(deltaMs / 1000);
    this.drawOverlay();
  }

  get selected(): LayerView | null {
    return this.rig.layers.find((l) => l.key === this.selectedKey) ?? null;
  }

  private drawOverlay(): void {
    const g = this.overlay.clear();
    const s = this.selection.clear();
    const { x: fx, y: fy } = this.rig.container;
    const z = this.zoom;
    const rig = this.assets.rig;
    g.lineStyle(1, 0x90a4ae, 1).lineBetween(0, fy, this.scale.width, fy);
    if (this.overlays.canvasFrame) {
      g.lineStyle(1, 0xb0bec5, 1).strokeRect(fx - rig.feet.x * z, fy - rig.feet.y * z, rig.canvas.width * z, rig.canvas.height * z);
    }
    if (this.overlays.collider) {
      // The physics collider in canvas px: world size divided by the rig's display scale.
      const w = (this.collider.width / rig.displayScale) * z;
      const h = (this.collider.height / rig.displayScale) * z;
      g.lineStyle(2, 0xff00ff, 1).strokeRect(fx - w / 2, fy - h, w, h);
    }
    const sel = this.selected;
    const region = (sel?.def as { region?: { x: number; y: number; width: number; height: number } } | undefined)?.region;
    if (region) {
      // Template region in canvas px (rest pose), relative to the feet like the rig container.
      s.lineStyle(2, 0x0288d1, 1).strokeRect(fx + (region.x - rig.feet.x) * z, fy + (region.y - rig.feet.y) * z, region.width * z, region.height * z);
    }
    if (sel && sel.image.visible) {
      const b = sel.image.getBounds();
      s.lineStyle(2, 0xff9100, 1).strokeRect(b.x, b.y, b.width, b.height);
      const a = this.rig.anchorWorld(sel.bone, sel.anchor());
      s.fillStyle(0xff9100, 1).fillCircle(fx + a.x * z, fy + a.y * z, 6);
    }
  }

  /**
   * Dragging with the mouse: moves the selected layer's offset (in its bone's rotated space) or its pivot.
   * Pivot changes keep the image in place on screen by compensating the offset.
   */
  private drag(p: Phaser.Input.Pointer): void {
    const sel = this.selected;
    if (!p.isDown || !sel) return;
    const dx = (p.x - p.prevPosition.x) / this.zoom;
    const dy = (p.y - p.prevPosition.y) / this.zoom;
    if (dx === 0 && dy === 0) return;
    const rot = sel.image.rotation;
    const c = Math.cos(-rot);
    const sn = Math.sin(-rot);
    const lx = (dx * c - dy * sn) / sel.image.scaleX;
    const ly = (dx * sn + dy * c) / sel.image.scaleY;
    if (this.dragMode === 'offset') {
      sel.def.offset = { x: Math.round((sel.def.offset.x + lx) * 10) / 10, y: Math.round((sel.def.offset.y + ly) * 10) / 10 };
    } else {
      this.movePivot(sel, lx, ly);
    }
    this.onEdited();
  }

  /**
   * Moves the rotation centre of a layer (part pivot or attachment anchor). Because every PNG shares the canvas,
   * the artwork stays where it is in the rest pose; only the point it rotates around changes.
   */
  movePivot(sel: LayerView, dx: number, dy: number): void {
    const rig = this.assets.rig;
    if (sel.kind === 'part') {
      const part = rig.parts.find((x) => x.id === sel.owner)!;
      const current = part.pivot ?? rig.bones.find((b) => b.id === part.bone)!.pivot;
      part.pivot = { x: Math.round((current.x + dx) * 10) / 10, y: Math.round((current.y + dy) * 10) / 10 };
    } else {
      const layer = sel.def as { attach?: string };
      const att = rig.attachments.find((a) => a.id === layer.attach);
      if (att) att.pivot = { x: Math.round((att.pivot.x + dx) * 10) / 10, y: Math.round((att.pivot.y + dy) * 10) / 10 };
    }
    this.rig.rebuild();
  }
}
