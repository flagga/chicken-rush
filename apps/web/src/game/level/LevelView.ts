import Phaser from 'phaser';
import { movedRect, type CompiledLevel } from '@chicken-rush/game-core';
import { ART_SCALE, BACKGROUND_LAYERS, COMMON_ART, TILE, WORLD_PIECES, type Hazard, type LevelArtManifest, type MovingPlatform, type Solid } from '@chicken-rush/protocol';
import { floatText, sparkles, stars } from '../fx';
import { outlined, screenLayer, VIEW, viewRect } from '../view';
import { music, sfx, type Music } from '../../audio';
import { WelcomeSigns } from './WelcomeSigns';

/**
 * Draws a level from the delivered track art (docs/LEVEL_ART_SPEC.md): ground tiles, planks, object blocks, hazards,
 * moving platforms, deco and parallax backgrounds per world region. Whatever has no art yet falls back to flat
 * placeholder shapes of the same size, so every world stays playable while the art is being made.
 * Purely visual: collision always comes from the level data in game-core.
 */

const MANIFEST = 'level-art';
/** Texture keys of the level art (also used by the story scenes: stall, legend, crowning). */
export const key = (folder: string) => `level:${folder}`;
export const bgKey = (folder: string, layer: string) => `level:${folder}:bg:${layer}`;
/** The trampoline (drawn for the gym, used on the track too). */
const TRAMPOLINE = 'level:trampoline';
const transitionKey = (name: string) => `level:${name}`;

export const LEVEL_COLORS = {
  ground: 0x8d6e63,
  grass: 0x7cb342,
  ice: 0xb3e5fc,
  conveyor: 0x546e7a,
  plank: 0xc28e5c,
  moving: 0xff9800,
  hazard: 0xe53935,
  water: 0x4fc3f7,
  object: 0xbcaaa4,
  checkpoint: 0xffeb3b,
  checkpointDone: 0x66bb6a,
};

const DEPTH = { bgFar: -30, bgMid: -29, bgNear: -28, transition: -27.5, haze: -27, decoBack: -5, terrain: 0, overlay: 1, dynamic: 2, checkpoint: 3, decoFront: 7 };
/** Horizontal scroll factor and how strongly a layer follows the floor line vertically (1 = fixed to the world). */
const PARALLAX: Record<string, { x: number; y: number }> = { far: { x: 0.08, y: 0 }, mid: { x: 0.25, y: 0.55 }, near: { x: 0.5, y: 0.85 } };
/**
 * Light veil between backgrounds and the play layer, so platforms read clearly against busy scenery; per world,
 * because a night sky must stay dark.
 */
const HAZE: Record<string, { color: number; alpha: number }> = { default: { color: 0xfff8f0, alpha: 0.28 }, aquarium: { color: 0xe0f7fa, alpha: 0.2 }, weltall: { color: 0x1a1030, alpha: 0.15 } };
/**
 * Transition art between two worlds drifts past at this fraction of the camera speed; it covers the screen while the
 * camera is within ±(screen/2)/factor of the boundary and fades out beyond.
 */
const TRANSITION_PARALLAX = 0.3;
/** Distance over which the backgrounds of neighbouring regions cross-fade (world px). */
const FADE = 640;

/** Queues the art manifest and everything it lists (atlases per world, backgrounds). Call from `preload()`. */
export function preloadLevelArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TRAMPOLINE)) scene.load.image(TRAMPOLINE, '/art/hub/gym_trampoline.png');
  const queue = (m: LevelArtManifest) => {
    for (const [folder, f] of Object.entries(m.folders)) {
      if (f.frames.length && !scene.textures.exists(key(folder))) scene.load.atlas(key(folder), `/art/level/${folder}.png`, `/art/level/${folder}.json`);
      for (const layer of f.backgrounds) if (!scene.textures.exists(bgKey(folder, layer))) scene.load.image(bgKey(folder, layer), `/art/level/${folder}_bg_${layer}.png`);
      for (const name of f.transitions) if (!scene.textures.exists(transitionKey(name))) scene.load.image(transitionKey(name), `/art/level/${name}.png`);
    }
  };
  if (scene.cache.json.exists(MANIFEST)) return queue(scene.cache.json.get(MANIFEST) as LevelArtManifest);
  scene.load.json(MANIFEST, '/art/level/manifest.json');
  scene.load.once(`filecomplete-json-${MANIFEST}`, (_k: string, _t: string, data: LevelArtManifest) => queue(data));
}

/** Deterministic per-tile choice of art variants, so the look does not change between visits. */
const hash = (a: number, b: number) => ((a * 73856093) ^ (b * 19349663)) >>> 0;

interface Mover {
  item: MovingPlatform | Hazard;
  view: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
  spin: boolean;
  /** Positioned by its centre (saws, wrecking balls) instead of the top-left corner. */
  centred?: boolean;
  /** Chain from a fixed anchor to the centre (wrecking ball). */
  chain?: { sprite: Phaser.GameObjects.TileSprite; anchor: { x: number; y: number } };
  /** Red danger glow that follows the hazard. */
  glow?: Phaser.GameObjects.Image;
}

const DANGER = 'level:danger-glow';
const DEPTH_PIT = -10;
/** Backgrounds reach this far beyond the view on every side (camera shake). */
const BG_MARGIN = 24;

export class LevelView {
  private readonly level;
  private readonly welcomeSigns: WelcomeSigns;
  private readonly trampolines: Array<{ s: Solid; img: Phaser.GameObjects.Image; scale: number }> = [];
  private readonly placeholderStatic: Phaser.GameObjects.Graphics;
  /** Placeholder surfaces (ice, conveyor, water) above the ground tiles. */
  private readonly placeholderOverlay: Phaser.GameObjects.Graphics;
  private readonly placeholderDynamic: Phaser.GameObjects.Graphics;
  private readonly checkpointGfx: Phaser.GameObjects.Graphics;
  private readonly movers: Mover[] = [];
  private readonly placeholderMovers: Array<MovingPlatform | Hazard> = [];
  private readonly checkpointFlags: Array<{ idle: Phaser.GameObjects.Image; active: Phaser.GameObjects.Image }> = [];
  private readonly backgrounds: Array<{ x: number; w: number; horizon: number; haze: Phaser.GameObjects.Rectangle; layers: Array<{ sprite: Phaser.GameObjects.TileSprite; layer: string }> }> = [];
  private readonly transitions: Array<{ boundary: number; image: Phaser.GameObjects.Image }> = [];
  private reached = -1;
  private musicCandidate: Music | null = null;
  private musicSince = 0;
  private musicPlaying: Music | null = null;
  /** Off during the race intro fly-over (see update). */
  private musicAllowed = true;

  constructor(
    private readonly scene: Phaser.Scene,
    compiled: CompiledLevel,
  ) {
    this.level = compiled.level;
    this.placeholderStatic = scene.add.graphics().setDepth(DEPTH.terrain);
    this.placeholderOverlay = scene.add.graphics().setDepth(DEPTH.overlay);
    this.placeholderDynamic = scene.add.graphics().setDepth(DEPTH.dynamic);
    this.checkpointGfx = scene.add.graphics().setDepth(DEPTH.checkpoint);
    this.ensureAnimations();
    this.buildBackgrounds();
    this.welcomeSigns = new WelcomeSigns(scene, this.level);
    scene.data.set('level:waterAt', (x: number, y: number) => this.waterAt(x, y));
    scene.data.set('level:trampolineAt', (x: number, y: number) => this.trampolineAt(x, y));
    this.buildPits();
    this.ensureDangerGlow();
    for (const s of this.level.solids) this.buildSolid(s);
    for (const mp of this.level.movingPlatforms) this.buildMoving(mp);
    for (const hz of this.level.hazards) this.buildHazard(hz);
    this.buildDecorations();
    this.buildFinish();
    this.buildCheckpoints();
  }

  // ---- art lookup

  /** World of the region covering `x` (nearest region if none covers it), or null when the level has no regions. */
  private worldAt(x: number): string | null {
    const regions = this.level.regions;
    if (!regions.length) return null;
    const inside = regions.find((r) => x >= r.x && x < r.x + r.w);
    if (inside) return inside.world;
    return [...regions].sort((a, b) => Math.min(Math.abs(x - a.x), Math.abs(x - a.x - a.w)) - Math.min(Math.abs(x - b.x), Math.abs(x - b.x - b.w)))[0]!.world;
  }

  private has(folder: string | null, name: string): boolean {
    return !!folder && this.scene.textures.exists(key(folder)) && this.scene.textures.get(key(folder)).has(name);
  }

  /** Art image at world position (top-left), 2× art shown at world scale; optional exact display size. */
  private image(folder: string, name: string, x: number, y: number, depth: number, size?: { w: number; h: number }) {
    const img = this.scene.add.image(x, y, key(folder), name).setOrigin(0, 0).setDepth(depth);
    if (size) img.setDisplaySize(size.w, size.h);
    else img.setScale(1 / ART_SCALE);
    return img;
  }

  private ensureAnimations(): void {
    const anims = this.scene.anims;
    const frames = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ key: key(COMMON_ART), frame: `${prefix}_${i + 1}` }));
    if (!anims.exists('level-conveyor') && this.has(COMMON_ART, 'conveyor_mid_1')) anims.create({ key: 'level-conveyor', frames: frames('conveyor_mid', 4), frameRate: 8, repeat: -1 });
    if (!anims.exists('level-water') && this.has(COMMON_ART, 'water_top_1')) anims.create({ key: 'level-water', frames: frames('water_top', 4), frameRate: 8, repeat: -1 });
    if (!anims.exists('level-laser') && this.has(COMMON_ART, 'laser_beam_1')) anims.create({ key: 'level-laser', frames: frames('laser_beam', 3), frameRate: 12, repeat: -1 });
  }

  // ---- static parts

  private buildBackgrounds(): void {
    // A margin around the view, so a camera shake never shows the empty canvas behind the backgrounds.
    const width = VIEW.width + 2 * BG_MARGIN;
    const height = VIEW.height + 2 * BG_MARGIN;
    // Screen-fixed backgrounds in design coordinates; sorted by depth inside the layer (far < mid < near < transition < haze).
    const bgLayer = screenLayer(this.scene, DEPTH.bgFar);
    for (const r of this.level.regions) {
      const layers = BACKGROUND_LAYERS.filter((l) => this.scene.textures.exists(bgKey(r.world, l))).map((layer) => {
        const depth = layer === 'far' ? DEPTH.bgFar : layer === 'mid' ? DEPTH.bgMid : DEPTH.bgNear;
        const sprite = this.scene.add.tileSprite(-BG_MARGIN, -BG_MARGIN, width, height, bgKey(r.world, layer)).setOrigin(0, 0).setDepth(depth);
        bgLayer.add(sprite);
        // Scale from the source image: the tile sprite renders through its own canvas of the sprite's size.
        const src = this.scene.textures.get(bgKey(r.world, layer)).getSourceImage();
        sprite.setTileScale(width / src.width, height / src.height);
        return { sprite, layer };
      });
      if (!layers.length) continue;
      const h = HAZE[r.world] ?? HAZE.default!;
      const haze = this.scene.add.rectangle(-BG_MARGIN, -BG_MARGIN, width, height, h.color, h.alpha).setOrigin(0, 0).setDepth(DEPTH.haze);
      bgLayer.add(haze);
      this.backgrounds.push({ x: r.x, w: r.w, horizon: r.horizon ?? this.level.bounds.height, haze, layers });
    }
    // Transition art where one world's region ends and the next begins (left half old world, right half new).
    const regions = [...this.level.regions].sort((a, b) => a.x - b.x);
    for (let i = 0; i + 1 < regions.length; i++) {
      const a = regions[i]!;
      const b = regions[i + 1]!;
      const name = `transition_${a.world}_${b.world}`;
      if (a.world === b.world || !this.scene.textures.exists(transitionKey(name))) continue;
      const image = this.scene.add.image(0, -BG_MARGIN, transitionKey(name)).setOrigin(0.5, 0).setDepth(DEPTH.transition);
      image.setDisplaySize((image.width / image.height) * height, height);
      bgLayer.add(image);
      this.transitions.push({ boundary: (a.x + a.w + b.x) / 2, image });
    }
    bgLayer.sort('depth');
  }

  /**
   * Pits read as drops, not as the meadow or field the background shows at floor height: a dark gradient fills every
   * stretch where no ground reaches the bottom of the level.
   */
  private buildPits(): void {
    const { width, height } = this.level.bounds;
    const floors = this.level.solids.filter((s) => !s.oneWay && s.y + s.h >= height).sort((a, b) => a.x - b.x);
    const g = this.scene.add.graphics().setDepth(DEPTH_PIT);
    let x = 0;
    const pit = (from: number, to: number) => {
      if (to - from < 8) return;
      // Start a little above the lower of the two edges, so the drop darkens right where the ground ends.
      const edges = floors.filter((f) => Math.abs(f.x + f.w - from) < 1 || Math.abs(f.x - to) < 1).map((f) => f.y);
      // From the lower ground edge down: dark quickly, so the background's horizon does not show as ground.
      const top = edges.length ? Math.max(...edges) : height - 4 * TILE;
      const mid = top + TILE;
      g.fillGradientStyle(0x1a0f24, 0x1a0f24, 0x1a0f24, 0x1a0f24, 0.15, 0.15, 0.9, 0.9).fillRect(from, top, to - from, mid - top);
      g.fillStyle(0x1a0f24, 0.9).fillRect(from, mid, to - from, height - mid);
      g.fillGradientStyle(0x1a0f24, 0x1a0f24, 0x000000, 0x000000, 0.75, 0.75, 0.95, 0.95).fillRect(from, height - 2 * TILE, to - from, 2 * TILE);
    };
    for (const f of floors) {
      if (f.x > x) pit(x, f.x);
      x = Math.max(x, f.x + f.w);
    }
    if (x < width) pit(x, width);
  }

  /**
   * Music of the world under the camera; the last region of a multi-world track (the stall finale) has its own.
   * A new world must stay under the camera for a second before its music starts (no flicker at a boundary, after a
   * respawn or during the intro fly-over, which pauses music changes altogether).
   */
  private updateMusic(cx: number, allowed: boolean): void {
    const regions = this.level.regions;
    const i = regions.findIndex((r) => cx >= r.x && cx < r.x + r.w);
    if (regions.length && i < 0) return;
    const world = (!regions.length ? 'finale' : regions.length > 2 && i === regions.length - 1 ? 'finale' : regions[i]!.world) as Music;
    const now = this.scene.time.now;
    if (world !== this.musicCandidate) {
      this.musicCandidate = world;
      this.musicSince = now;
    }
    if (allowed && (this.musicPlaying === null || now - this.musicSince >= 1000) && world !== this.musicPlaying) {
      this.musicPlaying = world;
      music(world);
    }
  }

  /** Soft red radial glow (code-drawn), placed behind spikes and saws so they read as dangerous in every world. */
  private ensureDangerGlow(): void {
    if (this.scene.textures.exists(DANGER)) return;
    const tex = this.scene.textures.createCanvas(DANGER, 64, 64);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,40,40,0.9)');
    grad.addColorStop(0.5, 'rgba(255,40,40,0.35)');
    grad.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex.refresh();
  }

  private dangerGlow(x: number, y: number, w: number, h: number): Phaser.GameObjects.Image {
    const img = this.scene.add.image(x, y, DANGER).setDisplaySize(w, h).setDepth(DEPTH.dynamic - 0.5).setAlpha(0.55);
    this.scene.tweens.add({ targets: img, alpha: 0.95, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    return img;
  }

  /** Feet within a trampoline's mat: it springs (squash and rebound) and the chicken view plays its boing. */
  private trampolineAt(x: number, y: number): boolean {
    const t = this.trampolines.find(({ s }) => x >= s.x - 12 && x <= s.x + s.w + 12 && Math.abs(y - s.y) < 26);
    if (!t) return false;
    this.scene.tweens.killTweensOf(t.img);
    t.img.setScale(t.img.scaleX, t.scale * 0.72);
    this.scene.tweens.add({ targets: t.img, scaleY: t.scale, duration: 420, ease: 'Elastic.Out' });
    return true;
  }

  private buildSolid(s: Solid): void {
    const world = this.worldAt(s.x + s.w / 2);
    const g = this.placeholderStatic;
    // Collision only: the look comes from a decoration (e.g. a desk you can run under, standing on its top).
    if (s.look === 'none') return;
    if (s.bounce) {
      // The trampoline art is wider than its 2-tile mat and stands on the floor with its legs.
      if (this.scene.textures.exists(TRAMPOLINE)) {
        const img = this.scene.add.image(s.x + s.w / 2, s.y + s.h + 6, TRAMPOLINE).setOrigin(0.5, 1).setDepth(DEPTH.terrain);
        img.setScale((s.w * 1.45) / img.width);
        this.trampolines.push({ s, img, scale: img.scaleY });
      } else g.fillStyle(0xff7a1a).fillRect(s.x, s.y, s.w, s.h);
      return;
    }
    if (s.look) {
      const folder = s.look.split('_')[0]!;
      if (this.has(folder, s.look)) this.image(folder, s.look, s.x, s.y, DEPTH.terrain, { w: s.w, h: s.h });
      else g.fillStyle(LEVEL_COLORS.object).fillRect(s.x, s.y, s.w, s.h).lineStyle(2, 0x6d4c41).strokeRect(s.x, s.y, s.w, s.h);
      return;
    }
    if (s.oneWay) {
      if (world && this.has(world, `${world}_oneway_mid`)) {
        const n = Math.max(1, Math.round(s.w / TILE));
        for (let i = 0; i < n; i++) {
          const variant = i > 0 && i < n - 1 && hash(s.x / TILE + i, s.y) % 3 === 0 && this.has(world, `${world}_oneway_mid_2`) ? 'mid_2' : 'mid';
          const part = i === 0 ? 'left' : i === n - 1 ? 'right' : variant;
          this.image(world, `${world}_oneway_${part}`, s.x + i * TILE, s.y, DEPTH.terrain);
        }
      } else {
        g.fillStyle(LEVEL_COLORS.plank).fillRect(s.x, s.y, s.w, Math.min(s.h, 10));
      }
      return;
    }
    if (world && this.has(world, `${world}_ground_fill`) && s.w >= 2 * TILE && s.h >= 2 * TILE) this.groundTiles(world, s);
    else {
      g.fillStyle(LEVEL_COLORS.ground).fillRect(s.x, s.y, s.w, s.h);
      if (s.surface === 'normal') g.fillStyle(LEVEL_COLORS.grass).fillRect(s.x, s.y, s.w, 6);
    }
    if (s.surface === 'ice') this.iceOverlay(s);
    if (s.surface === 'conveyor') this.conveyorOverlay(s);
  }

  /** True if another ground block touches this side over the block's full height, so the two read as one. */
  private joined(s: Solid, side: 'left' | 'right'): boolean {
    const bottom = (r: Solid) => Math.min(r.y + r.h, this.level.bounds.height);
    return this.level.solids.some((o) => o !== s && !o.oneWay && !o.look && (side === 'left' ? o.x + o.w === s.x : o.x === s.x + s.w) && o.y <= s.y && bottom(o) >= bottom(s));
  }

  /** Nine-part ground: corners and edges as tiles, the inside as one repeating fill with sparse variants. */
  private groundTiles(world: string, s: Solid): void {
    const cols = Math.round(s.w / TILE);
    const rows = Math.round(s.h / TILE);
    const joinL = this.joined(s, 'left');
    const joinR = this.joined(s, 'right');
    const tile = (name: string, c: number, r: number) => this.image(world, `${world}_ground_${name}`, s.x + c * TILE, s.y + r * TILE, DEPTH.terrain);
    const variant = (base: string, c: number, r: number) => (hash(s.x / TILE + c, s.y / TILE + r) % 4 === 0 && this.has(world, `${world}_ground_${base}_2`) ? `${base}_2` : base);
    for (let c = 0; c < cols; c++) {
      const h = c === 0 && !joinL ? 'left' : c === cols - 1 && !joinR ? 'right' : '';
      tile(h ? `top_${h}` : variant('top', c, 0), c, 0);
      tile(h ? `bottom_${h}` : 'bottom', c, rows - 1);
    }
    for (let r = 1; r < rows - 1; r++) {
      if (!joinL) tile('left', 0, r);
      if (!joinR) tile('right', cols - 1, r);
    }
    const c0 = joinL ? 0 : 1;
    const c1 = joinR ? cols : cols - 1;
    if (c1 > c0 && rows > 2) {
      const fx = s.x + c0 * TILE;
      const fill = this.scene.add
        .tileSprite(fx, s.y + TILE, (c1 - c0) * TILE, s.h - 2 * TILE, key(world), `${world}_ground_fill`)
        .setOrigin(0, 0)
        .setTileScale(1 / ART_SCALE)
        .setDepth(DEPTH.terrain);
      fill.setTilePosition((fx % 64) * ART_SCALE, ((s.y + TILE) % 64) * ART_SCALE);
      if (this.has(world, `${world}_ground_fill_2`)) {
        for (let r = 1; r < rows - 1; r++) for (let c = c0; c < c1; c++) if (hash(s.x / TILE + c, s.y / TILE + r) % 9 === 0) tile('fill_2', c, r);
      }
    }
  }

  private iceOverlay(s: Solid): void {
    if (!this.has(COMMON_ART, 'ice_top')) {
      this.placeholderOverlay.fillStyle(LEVEL_COLORS.ice).fillRect(s.x, s.y, s.w, 10);
      return;
    }
    const n = Math.round(s.w / TILE);
    for (let i = 0; i < n; i++) this.image(COMMON_ART, i === 0 ? 'ice_top_left' : i === n - 1 ? 'ice_top_right' : 'ice_top', s.x + i * TILE, s.y, DEPTH.overlay);
  }

  private conveyorOverlay(s: Solid): void {
    const dir = Math.sign(s.conveyorSpeed) || 1;
    if (!this.has(COMMON_ART, 'conveyor_mid_1')) {
      const g = this.placeholderOverlay;
      g.fillStyle(LEVEL_COLORS.conveyor).fillRect(s.x, s.y, s.w, 16);
      g.fillStyle(0xffffff, 0.7);
      for (let ax = s.x + 20; ax < s.x + s.w - 20; ax += 40) g.fillTriangle(ax - 6 * dir, s.y + 3, ax - 6 * dir, s.y + 13, ax + 6 * dir, s.y + 8);
      return;
    }
    const n = Math.round(s.w / TILE);
    for (let i = 0; i < n; i++) {
      const x = s.x + i * TILE;
      if (i === 0 || i === n - 1) this.image(COMMON_ART, i === 0 ? 'conveyor_left' : 'conveyor_right', x, s.y, DEPTH.overlay);
      else this.scene.add.sprite(x, s.y, key(COMMON_ART), 'conveyor_mid_1').setOrigin(0, 0).setScale(1 / ART_SCALE).setDepth(DEPTH.overlay).setFlipX(dir < 0).play('level-conveyor');
    }
  }

  private buildMoving(mp: MovingPlatform): void {
    const world = this.worldAt(mp.x + mp.w / 2);
    if (world && this.has(world, `${world}_moving`)) {
      const ratio = WORLD_PIECES.moving.h / WORLD_PIECES.moving.w;
      this.movers.push({ item: mp, view: this.image(world, `${world}_moving`, mp.x, mp.y, DEPTH.dynamic, { w: mp.w, h: mp.w * ratio }), spin: false });
    } else this.placeholderMovers.push(mp);
  }

  private buildHazard(hz: Hazard): void {
    const world = this.worldAt(hz.x + hz.w / 2);
    if (hz.look) {
      const folder = hz.look.split('_')[0]!;
      if (this.has(folder, hz.look)) {
        const img = this.scene.add.image(hz.x + hz.w / 2, hz.y + hz.h / 2, key(folder), hz.look).setDisplaySize(hz.w, hz.h).setDepth(DEPTH.dynamic);
        const chain =
          hz.anchor && this.has(folder, `${folder}_chain`)
            ? {
                sprite: this.scene.add.tileSprite(hz.anchor.x, hz.anchor.y, WORLD_PIECES.chain.w, 1, key(folder), `${folder}_chain`).setOrigin(0.5, 0).setTileScale(1 / ART_SCALE).setDepth(DEPTH.dynamic),
                anchor: hz.anchor,
              }
            : undefined;
        this.movers.push({ item: hz, view: img, spin: false, centred: true, chain });
        return;
      }
    }
    if (hz.kind === 'saw' && world && this.has(world, `${world}_saw`)) {
      const img = this.scene.add.image(hz.x + hz.w / 2, hz.y + hz.h / 2, key(world), `${world}_saw`).setDisplaySize(hz.w, hz.h).setDepth(DEPTH.dynamic);
      this.movers.push({ item: hz, view: img, spin: true, centred: true, glow: this.dangerGlow(hz.x + hz.w / 2, hz.y + hz.h / 2, hz.w * 2, hz.h * 2) });
      return;
    }
    if (hz.kind === 'spikes' && world && this.has(world, `${world}_spikes`)) {
      const box = this.scene.add.container(hz.x, hz.y).setDepth(DEPTH.dynamic);
      for (let x = 0; x < hz.w; x += WORLD_PIECES.spikes.w) box.add(this.scene.add.image(x, hz.h - WORLD_PIECES.spikes.h, key(world), `${world}_spikes`).setOrigin(0, 0).setScale(1 / ART_SCALE));
      const glow = this.dangerGlow(hz.x + hz.w / 2, hz.y + hz.h, hz.w + 32, 56);
      if (hz.motion) this.movers.push({ item: hz, view: box, spin: false, glow });
      return;
    }
    if (hz.kind === 'water' && !hz.motion && this.has(COMMON_ART, 'water_fill')) {
      for (let x = 0; x < hz.w; x += TILE) this.scene.add.sprite(hz.x + x, hz.y, key(COMMON_ART), 'water_top_1').setOrigin(0, 0).setScale(1 / ART_SCALE).setDepth(DEPTH.overlay).play('level-water');
      if (hz.h > TILE) this.scene.add.tileSprite(hz.x, hz.y + TILE, hz.w, hz.h - TILE, key(COMMON_ART), 'water_fill').setOrigin(0, 0).setTileScale(1 / ART_SCALE).setDepth(DEPTH.overlay);
      return;
    }
    if (hz.kind === 'water' && !hz.motion) {
      this.placeholderOverlay.fillStyle(LEVEL_COLORS.water, 0.85).fillRect(hz.x, hz.y, hz.w, hz.h);
      return;
    }
    if (hz.kind === 'laser' && this.has(COMMON_ART, 'laser_beam_1')) {
      const box = this.laser(hz);
      if (hz.motion) this.movers.push({ item: hz, view: box, spin: false });
      return;
    }
    this.placeholderMovers.push(hz);
  }

  /**
   * Laser barrier as one unit (positioned at the hazard's top-left): an animated beam along the long side with an
   * emitter at each end; vertical when the hazard is taller than wide.
   */
  private laser(hz: Hazard): Phaser.GameObjects.Container {
    const box = this.scene.add.container(hz.x, hz.y).setDepth(DEPTH.dynamic);
    const vertical = hz.h > hz.w;
    const length = vertical ? hz.h : hz.w;
    const across = vertical ? hz.w : hz.h;
    for (let d = TILE / 2; d < length - TILE / 2; d += TILE) {
      const beam = this.scene.add.sprite(0, 0, key(COMMON_ART), 'laser_beam_1').setScale(1 / ART_SCALE).play('level-laser');
      if (vertical) beam.setPosition(across / 2, d + TILE / 2).setAngle(90);
      else beam.setPosition(d + TILE / 2, across / 2);
      box.add(beam);
    }
    if (this.has(COMMON_ART, 'laser_emitter')) {
      for (const end of [0, 1]) {
        const at = end === 0 ? TILE / 4 : length - TILE / 4;
        const emitter = this.scene.add.image(0, 0, key(COMMON_ART), 'laser_emitter').setScale(1 / ART_SCALE);
        // The emitter art points right; turn it so it faces along the beam from either end.
        if (vertical) emitter.setPosition(across / 2, at).setAngle(end === 0 ? 90 : -90);
        else emitter.setPosition(at, across / 2).setAngle(end === 0 ? 0 : 180);
        box.add(emitter);
      }
    }
    return box;
  }

  private buildDecorations(): void {
    for (const d of this.level.decorations) {
      if (d.kind === 'label') {
        if (d.label && !this.buildSign(d.label, d.x, d.y + d.h)) this.scene.add.text(d.x, d.y, d.label, outlined(15)).setDepth(DEPTH.decoBack);
        continue;
      }
      const folder = this.has(COMMON_ART, d.kind) ? COMMON_ART : d.kind.split('_')[0]!;
      if (!this.has(folder, d.kind)) continue;
      this.image(folder, d.kind, d.x, d.y, d.layer === 'front' ? DEPTH.decoFront : DEPTH.decoBack, { w: d.w, h: d.h }).setFlipX(d.flipX);
    }
  }

  /**
   * Pictogram sign standing on the floor at (x, bottom): a wooden board with key caps and icons instead of words.
   * Tokens (space separated): `[X]` key cap, `[_]` space bar, `icon:<name>` item icon, anything else as a symbol.
   * Returns false when the label has no pictogram tokens or the art is missing (then it stays a text label).
   */
  private buildSign(label: string, x: number, bottom: number): boolean {
    const s = this.scene;
    const tokens = label.split(' ').filter(Boolean);
    if (!tokens.some((t) => t.startsWith('[') || t.startsWith('icon:')) || !this.has(COMMON_ART, 'sign_board') || !s.textures.exists('ui:key_cap')) return false;
    const KEY = 22;
    const parts: Phaser.GameObjects.GameObject[] = [];
    let cx = 0;
    for (const t of tokens) {
      if (t === '[_]' && s.textures.exists('ui:key_wide')) {
        parts.push(s.add.image(cx, 0, 'ui:key_wide').setOrigin(0, 0.5).setDisplaySize(KEY * 2.6, KEY));
        cx += KEY * 2.6;
      } else if (t.startsWith('[')) {
        parts.push(s.add.image(cx, 0, 'ui:key_cap').setOrigin(0, 0.5).setDisplaySize(KEY, KEY));
        parts.push(s.add.text(cx + KEY / 2, -1, t.slice(1, -1), outlined(12, { color: '#3b2352', strokeThickness: 0 })).setOrigin(0.5));
        cx += KEY;
      } else if (t.startsWith('icon:')) {
        if (!s.textures.exists(`icon:${t.slice(5)}`)) continue;
        const icon = s.add.image(cx, 0, `icon:${t.slice(5)}`).setOrigin(0, 0.5);
        icon.setScale(KEY / Math.max(icon.width, icon.height));
        parts.push(icon);
        cx += KEY;
      } else {
        const sym = s.add.text(cx, 0, t, outlined(15)).setOrigin(0, 0.5);
        parts.push(sym);
        cx += sym.width;
      }
      cx += 4;
    }
    const content = cx - 4;
    const w = Math.max(64, content + 22);
    const h = 52;
    this.image(COMMON_ART, 'sign_board', x, bottom - h, DEPTH.decoBack, { w, h });
    s.add.container(x + (w - content) / 2, bottom - h / 2, parts).setDepth(DEPTH.decoBack);
    return true;
  }

  /** Centre of the Golden Nest's bowl (the finish on the full track and the finale), null on other levels. */
  get goldenNest(): { x: number; y: number } | null {
    const d = this.level.decorations.find((o) => o.kind === 'golden_nest');
    return d ? { x: d.x + d.w / 2, y: d.y + d.h * 0.45 } : null;
  }

  /** The crowning: a burst of golden light over the nest, the statue sparkles, the crowd cheers. */
  crown(): void {
    const nest = this.goldenNest;
    if (!nest) return;
    const s = this.scene;
    const light = s.add.pointlight(nest.x, nest.y - 40, 0xffd54f, 40, 0.6).setDepth(DEPTH.decoBack - 1);
    s.tweens.add({ targets: light, radius: 420, intensity: 0, duration: 1400, ease: 'Quad.Out', onComplete: () => light.destroy() });
    sparkles(s, nest.x, nest.y - 60, 30, 260);
    stars(s, nest.x, nest.y - 70, 8);
    sfx('crowd_cheer', { volume: 0.8 });
  }

  private buildFinish(): void {
    const f = this.level.finish;
    const nest = this.goldenNest;
    if (nest) {
      // The golden glow over the nest is visible from far away: that is where you run to.
      const glow = this.scene.add.pointlight(nest.x, nest.y - 50, 0xffc83d, 230, 0.08).setDepth(DEPTH.decoBack - 1);
      this.scene.tweens.add({ targets: glow, intensity: 0.13, radius: 260, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.scene.time.addEvent({ delay: 600, loop: true, callback: () => sparkles(this.scene, nest.x + Phaser.Math.Between(-30, 30), nest.y - Phaser.Math.Between(50, 110), 1, 20) });
      this.cheerCrowd();
      return;
    }
    if (this.has(COMMON_ART, 'finish_gate')) {
      const gate = { w: 160, h: 192 };
      this.image(COMMON_ART, 'finish_gate', f.x + f.w / 2 - gate.w / 2, f.y + f.h - gate.h, DEPTH.decoBack, gate);
      this.cheerCrowd();
      return;
    }
    const g = this.placeholderStatic;
    for (let i = 0; i < f.h / 10; i++) for (let j = 0; j < f.w / 10; j++) g.fillStyle((i + j) % 2 ? 0x000000 : 0xffffff, 0.8).fillRect(f.x + j * 10, f.y + i * 10, 10, 10);
  }

  /** The crowd at the finish hops up and down (two groups slightly out of step). */
  private cheerCrowd(): void {
    this.scene.children.list
      .filter((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image && o.frame.name === 'finish_crowd')
      .forEach((img, i) => this.scene.tweens.add({ targets: img, y: img.y - 5, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.InOut', delay: i * 130 }));
  }

  private buildCheckpoints(): void {
    if (!this.has(COMMON_ART, 'checkpoint_idle')) return;
    for (const cp of this.level.checkpoints) {
      const x = cp.spawn.x - 16;
      const y = cp.spawn.y - 96;
      this.checkpointFlags.push({ idle: this.image(COMMON_ART, 'checkpoint_idle', x, y, DEPTH.checkpoint), active: this.image(COMMON_ART, 'checkpoint_active', x, y, DEPTH.checkpoint).setVisible(false) });
    }
  }

  // ---- per frame

  /** Whether a point is in water (a chicken dying there splashes instead of the usual poof). */
  waterAt(x: number, y: number): boolean {
    return this.level.hazards.some((h) => h.kind === 'water' && x >= h.x && x <= h.x + h.w && y >= h.y - 8 && y <= h.y + h.h + 40);
  }

  /** Reached checkpoints (count) for the flags; cheap to call every frame. */
  setCheckpoints(reached: number): void {
    if (reached === this.reached) return;
    // Just crossed the next one (not on the first call or a reset): sparkles, stars and the flag shooting up.
    const crossed = this.reached >= 0 && reached === this.reached + 1 ? this.level.checkpoints[reached - 1] : undefined;
    this.reached = reached;
    if (crossed) {
      const top = crossed.spawn.y - 90;
      sparkles(this.scene, crossed.spawn.x, top, 12, 160);
      stars(this.scene, crossed.spawn.x, top, 3);
      floatText(this.scene, crossed.spawn.x, top - 8, `Checkpoint ${reached}/${this.level.checkpoints.length}`, '#ffe082');
      sfx('checkpoint', { volume: 0.6 });
    }
    if (this.checkpointFlags.length) {
      this.checkpointFlags.forEach((f, i) => {
        f.idle.setVisible(i >= reached);
        f.active.setVisible(i < reached);
        if (crossed && i === reached - 1) {
          const bottom = f.active.y + f.active.displayHeight;
          const h = f.active.displayHeight;
          f.active.setScale(f.active.scaleX, 0).setY(bottom);
          this.scene.tweens.add({ targets: f.active, scaleY: h / f.active.height, y: bottom - h, duration: 260, ease: 'Back.Out' });
        }
      });
      return;
    }
    const g = this.checkpointGfx.clear();
    this.level.checkpoints.forEach((cp, i) => {
      const done = i < reached;
      g.fillStyle(done ? LEVEL_COLORS.checkpointDone : LEVEL_COLORS.checkpoint, 0.35).fillRect(cp.x, cp.y, cp.w, cp.h);
      g.fillStyle(done ? LEVEL_COLORS.checkpointDone : LEVEL_COLORS.checkpoint).fillRect(cp.x + cp.w / 2 - 2, cp.y, 4, cp.h);
    });
  }

  /** Moving parts at race time `t` (the simulation's function of time) and the parallax backgrounds. */
  /** `music: false` keeps the current music (race intro fly-over across all worlds). */
  update(t: number, opts: { music?: boolean } = {}): void {
    this.musicAllowed = opts.music ?? true;
    for (const m of this.movers) {
      const r = movedRect(m.item, m.item.motion, t);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      if (m.centred) m.view.setPosition(cx, cy);
      else m.view.setPosition(r.x, r.y);
      m.glow?.setPosition(cx, m.centred ? cy : r.y + r.h);
      if (m.spin) m.view.setRotation(t * 6);
      if (m.chain) {
        const { sprite, anchor } = m.chain;
        sprite.height = Math.hypot(cx - anchor.x, cy - anchor.y);
        sprite.setRotation(Math.atan2(cy - anchor.y, cx - anchor.x) - Math.PI / 2);
      }
    }
    const g = this.placeholderDynamic.clear();
    for (const item of this.placeholderMovers) {
      const r = movedRect(item, item.motion, t);
      if (!('kind' in item)) {
        g.fillStyle(LEVEL_COLORS.moving).fillRect(r.x, r.y, r.w, r.h);
        continue;
      }
      g.fillStyle(item.kind === 'water' ? LEVEL_COLORS.water : LEVEL_COLORS.hazard);
      if (item.kind === 'saw') g.fillCircle(r.x + r.w / 2, r.y + r.h / 2, r.w / 2);
      else if (item.kind === 'spikes') {
        const n = Math.max(1, Math.round(r.w / 10));
        for (let i = 0; i < n; i++) {
          const sx = r.x + (i * r.w) / n;
          g.fillTriangle(sx, r.y + r.h, sx + r.w / n / 2, r.y, sx + r.w / n, r.y + r.h);
        }
      } else g.fillRect(r.x, r.y, r.w, r.h);
    }
    this.updateBackgrounds();
  }

  private updateBackgrounds(): void {
    const cam = this.scene.cameras.main;
    const view = viewRect(cam);
    const cx = view.cx;
    this.welcomeSigns.update(cx);
    for (const t of this.transitions) {
      // Screen offset of the art's centre: positive while the boundary is still ahead (the old world's half shows).
      const offset = (t.boundary - cx) * TRANSITION_PARALLAX;
      // Fully shown while it covers the screen with room to spare, gone by the time its edge would enter the screen,
      // so no hard vertical edge ever slides through the picture.
      const slack = (t.image.displayWidth - VIEW.width) / 2;
      const fade = Math.min(slack, VIEW.width / 4);
      const alpha = Phaser.Math.Clamp((slack - Math.abs(offset)) / fade, 0, 1);
      t.image.setVisible(alpha > 0).setAlpha(alpha).setX(VIEW.width / 2 + offset);
    }
    this.updateMusic(cx, this.musicAllowed);
    if (!this.backgrounds.length) return;
    const weights = this.backgrounds.map((b) => {
      const dist = cx < b.x ? b.x - cx : cx > b.x + b.w ? cx - b.x - b.w : 0;
      return Phaser.Math.Clamp(1 - dist / FADE, 0, 1);
    });
    // The veils of neighbouring worlds share one weight, so near a boundary the screen is not veiled twice.
    const total = weights.reduce((a, w) => a + w, 0) || 1;
    this.backgrounds.forEach((b, i) => {
      const alpha = weights[i]!;
      b.haze.setVisible(alpha > 0).setAlpha(alpha / total);
      for (const { sprite, layer } of b.layers) {
        sprite.setVisible(alpha > 0).setAlpha(alpha);
        if (alpha === 0) continue;
        const p = PARALLAX[layer]!;
        sprite.tilePositionX = (view.left * p.x) / sprite.tileScaleX;
        // The art's bottom edge follows the floor line (horizon) on screen, damped per layer; the far sky stays put.
        // Never above the screen's bottom edge, or the layer's lower border shows as a stripe in pits.
        sprite.y = Math.max(0, p.y * (b.horizon - view.bottom)) - BG_MARGIN;
      }
    });
  }
}
