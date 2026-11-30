import Phaser from 'phaser';
import type { Appearance } from '../appearance';
import { fxKey, preloadFx, sparkles } from '../fx';
import { preloadLevelArt } from '../level/LevelView';
import { preloadChickenAtlas } from '../rig/ChickenRig';
import { outlined } from '../view';
import { backdrop, commonPiece, piece, STAGE, StageChicken } from './stage';

export interface LegendSetup {
  /** The chickens already in the stall (page 2 shows them asleep on the perches). */
  sleepers: Appearance[];
  /** The player's name, written on the egg (page 6). */
  name: string;
  /** Pages with a drawn picture (art/story/story_<n>.png); the others are composed from the level art. */
  drawn: number[];
  drawnEgg?: boolean;
  mapFliers: string[];
}

const NIGHT = 0x5a64b4;
/** Chickens asleep in the moonlit stall (page 2). */
const MOONLIGHT = 0xbfc3ea;
const PAGES = 6;
export const MAP_STATIONS = [
  { world: 'buero', label: 'Cyberhouse', x: 0.079, y: 0.564 },
  { world: 'stall', label: 'Hühnerstall', x: 0.2, y: 0.718 },
  { world: 'aquarium', label: 'Aquarium', x: 0.326, y: 0.548 },
  { world: 'weltall', label: 'Weltall', x: 0.467, y: 0.707 },
  { world: 'freistadt', label: 'Freistadt', x: 0.611, y: 0.571 },
  { world: 'comic', label: 'Heldinnen', x: 0.779, y: 0.678 },
] as const;

/**
 * The legend of the Golden Chicken (docs/STORY.md, Prolog) as a picture book: six pictures with small motions, cross-
 * fading from one to the next. The text is read out by the page around it (LegendPage.vue); the scene only shows.
 */
export class LegendScene extends Phaser.Scene {
  private setup!: LegendSetup;
  private pages: Phaser.GameObjects.Container[] = [];
  private chickens: StageChicken[][] = [];
  private current = -1;
  private mapFliers: Phaser.GameObjects.Image[] = [];
  private mapTime = 0;
  private mapFlightCenter = { x: 1505, y: 412 };
  private egg: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('legend');
  }

  init(data: { setup: LegendSetup }): void {
    this.setup = data.setup;
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this);
    if (!this.textures.exists('hub:perch')) this.load.image('hub:perch', '/art/hub/perch.png');
    if (!this.textures.exists('hub:bg')) this.load.image('hub:bg', '/art/hub/hub_bg.png');
    for (const n of this.setup.drawn) this.load.image(`story:${n}`, `/art/story/story_${n}${n === 2 ? '_bg' : ''}.png`);
    for (const name of this.setup.mapFliers) this.load.image(name, `/art/${name}.png`);
    if (this.setup.drawnEgg) this.load.image('story:egg', '/art/ui/ui_egg.png');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#1d1b3a');
    for (let n = 1; n <= PAGES; n++) {
      const c = this.add.container(0, 0).setAlpha(0).setVisible(false);
      this.chickens.push([]);
      const drawn = this.textures.exists(`story:${n}`);
      if (drawn) c.add(this.add.image(STAGE.width / 2, STAGE.height / 2, `story:${n}`).setDisplaySize(STAGE.width, STAGE.height));
      if (!drawn || n === 2 || n === 4 || n === 6) this.compose(n, c, drawn);
      this.pages.push(c);
    }
    this.game.events.emit('legend-ready');
  }

  /** Cross-fade to page `n` (1-based). */
  show(n: number): void {
    const next = this.pages[n - 1];
    if (!next || n - 1 === this.current) return;
    const prev = this.pages[this.current];
    this.current = n - 1;
    next.setVisible(true);
    this.tweens.add({ targets: next, alpha: 1, duration: 600 });
    // Slow zoom around the middle: the picture breathes a little while it is read out.
    this.tweens.killTweensOf(this.cameras.main);
    this.cameras.main.setZoom(n === 4 ? 1 : 1.05);
    if (n !== 4) this.tweens.add({ targets: this.cameras.main, zoom: 1, duration: 9000, ease: 'Sine.Out' });
    if (prev) this.tweens.add({ targets: prev, alpha: 0, duration: 600, onComplete: () => prev.setVisible(false) });
  }

  /** The egg cracks (end of the legend). */
  crack(): void {
    if (!this.egg) return;
    this.tweens.add({ targets: this.egg, angle: { from: -12, to: 12 }, duration: 70, yoyo: true, repeat: 4 });
    this.time.delayedCall(600, () => {
      sparkles(this, this.egg!.x, this.egg!.y - 120, 30, 320);
      this.cameras.main.flash(300, 255, 250, 220);
    });
  }

  override update(_t: number, ms: number): void {
    for (const c of this.chickens[this.current] ?? []) c.update(ms / 1000);
    if (this.current === 3) {
      this.mapTime += ms / 1000;
      this.positionMapFliers();
    }
  }

  private compose(n: number, c: Phaser.GameObjects.Container, drawn: boolean): void {
    const W = STAGE.width;
    const H = STAGE.height;
    const floor = H - 150;
    if (n === 1) {
      // Night over the office; in the back the stall's warm window light, stars twinkling.
      c.add(backdrop(this, 'buero', ['far', 'mid'], NIGHT));
      c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x101030, 0.35));
      for (let i = 0; i < 46; i++) c.add(this.twinkle(Phaser.Math.Between(20, W - 20), Phaser.Math.Between(20, H * 0.45)));
      const glow = this.add.pointlight(W * 0.78, H * 0.62, 0xffb84d, 260, 0.5);
      this.tweens.add({ targets: glow, intensity: 0.7, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      c.add(glow);
      const door = piece(this, 'stall', 'stall_deco_barn_door', W * 0.78, H * 0.78, 300);
      if (door) c.add(door.setTint(0xb0a0d0));
    } else if (n === 2) {
      // The stall at night: perches full of sleeping chickens (the real ones), little Zzz rising.
      if (!drawn) {
        c.add(backdrop(this, 'stall', ['far', 'mid'], NIGHT));
        c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x101030, 0.3));
      }
      const rows = [floor - 420, floor - 200, floor];
      const sleepers = this.setup.sleepers.slice(0, 12);
      rows.forEach((y, r) => {
        if (r < 2) c.add(this.plank(W * 0.18, y, W * 0.64));
        const inRow = sleepers.filter((_, i) => i % 3 === r);
        inRow.forEach((look, i) => {
          const x = W * 0.24 + ((i + 0.5) * (W * 0.52)) / Math.max(1, inRow.length);
          const ch = new StageChicken(this, look, x, y + 6, { facing: i % 2 ? -1 : 1, scale: 2.2 });
          ch.shade = MOONLIGHT;
          c.add(ch.view.container);
          this.chickens[1]!.push(ch);
          this.time.addEvent({ delay: Phaser.Math.Between(1400, 2600), loop: true, callback: () => c.visible && this.zzz(c, x + 40, y - 175) });
        });
      });
      if (!drawn) {
        const lantern = piece(this, 'stall', 'stall_deco_lantern', W * 0.86, 330, 220);
        if (lantern) c.add(lantern);
      }
    } else if (n === 3) {
      // The barn, the Golden Chicken on its nest, glowing.
      c.add(backdrop(this, 'stall', ['far', 'mid', 'near'], 0xd8c8b0));
      const glow = this.add.pointlight(W / 2, floor - 260, 0xffc83d, 520, 0.35);
      this.tweens.add({ targets: glow, intensity: 0.55, radius: 600, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      c.add(glow);
      const nest = commonPiece(this, 'golden_nest', W / 2, floor + 40, 380);
      const statue = commonPiece(this, 'golden_statue', W / 2, floor - 120, 430);
      for (const o of [nest, statue]) if (o) c.add(o);
      for (const x of [W * 0.2, W * 0.8]) {
        const stand = piece(this, 'stall', 'stall_deco_hay_stand', x, floor + 40, 240);
        if (stand) c.add(stand);
      }
      this.time.addEvent({ delay: 260, loop: true, callback: () => c.visible && sparkles(this, W / 2 + Phaser.Math.Between(-200, 200), floor - Phaser.Math.Between(150, 550), 1, 40) });
    } else if (n === 4) {
      if (drawn) {
        for (const station of MAP_STATIONS) this.mapLabel(c, station.x * W, station.y * H, station.label);
        this.addMapFliers(c);
        return;
      }
      // A treasure map: the worlds of the great run in a row, a dashed path through them, the nest at the end.
      c.add(this.add.rectangle(W / 2, H / 2, W, H, 0xe9d3a4));
      c.add(this.add.rectangle(W / 2, H / 2, W - 80, H - 80, 0xf6e7c4).setStrokeStyle(10, 0x8a5a22));
      const spots = MAP_STATIONS.map((_, i) => ({ x: 230 + i * 248, y: H / 2 + (i % 2 ? 150 : -110) }));
      const path = this.add.graphics();
      c.add(path);
      const end = { x: W - 170, y: H / 2 + 60 };
      const points = [{ x: 120, y: H / 2 + 260 }, ...spots, end];
      this.dashed(path, points);
      MAP_STATIONS.forEach(({ world, label }, i) => {
        const s = spots[i]!;
        const frame = this.add.rectangle(s.x, s.y, 232, 142, 0xffffff).setStrokeStyle(8, 0x3b2352);
        const img = this.textures.exists(`level:${world}:bg:far`) ? this.add.image(s.x, s.y, `level:${world}:bg:far`).setDisplaySize(220, 130) : null;
        c.add(frame);
        if (img) c.add(img);
        this.mapLabel(c, s.x, s.y + 105, label);
      });
      const nest = commonPiece(this, 'golden_nest', end.x, end.y + 60, 120);
      const statue = commonPiece(this, 'golden_statue', end.x, end.y + 20, 140);
      for (const o of [nest, statue]) if (o) c.add(o);
      c.add(this.add.text(end.x, end.y - 150, '★', outlined(64, { color: '#ffc83d' })).setOrigin(0.5));
      const city = spots[5]!;
      this.mapFlightCenter = { x: city.x, y: city.y - 117 };
      this.addMapFliers(c);
    } else if (n === 5) {
      // Oma Gertrude close up: the page puts her portrait in the middle, the warm barn softly behind.
      if (this.textures.exists('hub:bg')) {
        const barn = this.add.image(W / 2, H / 2, 'hub:bg');
        c.add(barn.setScale(Math.max(W / barn.width, H / barn.height) * 1.15));
        c.add(this.add.rectangle(W / 2, H / 2, W, H, 0xfff3d6, 0.3));
        const glow = this.add.pointlight(W / 2, H * 0.4, 0xffd54f, 520, 0.18);
        c.add(glow);
      } else {
        c.add(backdrop(this, 'stall', ['far', 'mid'], 0xc8b8a0));
        c.add(this.add.rectangle(W / 2, H / 2, W, H, 0xfff3d6, 0.35));
      }
    } else if (n === 6) {
      // One egg in the straw, in the moonlight, the player's name on it.
      if (!drawn) {
        c.add(backdrop(this, 'stall', ['far', 'mid', 'near'], NIGHT));
        c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x101030, 0.4));
        c.add(this.add.pointlight(W / 2, floor - 220, 0xdde6ff, 420, 0.35));
        const hay = piece(this, 'stall', 'stall_deco_hay_pile', W / 2, floor + 60, 200);
        if (hay) c.add(hay.setScale(hay.scale * 1.6, hay.scale));
      }
      this.egg = this.makeEgg(W / 2, drawn ? H * 0.79 : floor + 10, this.setup.name);
      c.add(this.egg);
      this.tweens.add({ targets: this.egg, angle: { from: -4, to: 4 }, duration: 160, yoyo: true, repeat: -1, repeatDelay: 1300, ease: 'Sine.InOut' });
    }
  }

  private twinkle(x: number, y: number): Phaser.GameObjects.Image | Phaser.GameObjects.Arc {
    const star = this.textures.exists(fxKey('sparkle')) ? this.add.image(x, y, fxKey('sparkle')).setScale(Phaser.Math.FloatBetween(0.3, 0.7)) : this.add.circle(x, y, 3, 0xffffff);
    this.tweens.add({ targets: star, alpha: { from: 0.2, to: 1 }, duration: Phaser.Math.Between(700, 1600), yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 1500) });
    return star;
  }

  private mapLabel(page: Phaser.GameObjects.Container, x: number, y: number, label: string): void {
    const text = this.add.text(x, y, label, outlined(35, {
      color: '#442847', strokeThickness: 0, fontStyle: '700',
    })).setOrigin(0.5);
    const plaque = this.add.graphics();
    const width = text.width + 34;
    const height = text.height + 14;
    plaque.fillStyle(0xffedc1, 0.98).fillRoundedRect(x - width / 2, y - height / 2, width, height, 11);
    plaque.lineStyle(3, 0x8b563a).strokeRoundedRect(x - width / 2, y - height / 2, width, height, 11);
    page.add([plaque, text]);
  }

  private addMapFliers(page: Phaser.GameObjects.Container): void {
    for (const key of this.setup.mapFliers) {
      if (!this.textures.exists(key)) continue;
      const flier = this.add.image(0, 0, key);
      flier.setScale(91 / flier.width);
      this.mapFliers.push(flier);
      page.add(flier);
    }
    this.positionMapFliers();
  }

  private positionMapFliers(): void {
    this.mapFliers.forEach((flier, i) => {
      const phase = this.mapTime * (0.92 + i * 0.13) + i * Math.PI;
      const heading = Math.cos(phase);
      flier.setPosition(this.mapFlightCenter.x + Math.sin(phase) * (122 - i * 22), this.mapFlightCenter.y + Math.cos(phase) * 42 + i * 58);
      flier.setFlipX(heading < 0);
      flier.setRotation(-Math.sin(phase) * 0.13);
    });
  }

  /** A perch: the painted perch art stretched along, or the stall's plank art without it. */
  private plank(x: number, y: number, width: number): Phaser.GameObjects.GameObject {
    if (this.textures.exists('hub:perch')) {
      const perch = this.add.image(x, y, 'hub:perch').setOrigin(0, 0);
      return perch.setDisplaySize(width, 34).setTint(MOONLIGHT);
    }
    const c = this.add.container(0, 0);
    const tile = 80;
    const n = Math.max(3, Math.round(width / tile));
    for (let i = 0; i < n; i++) {
      const name = i === 0 ? 'stall_oneway_left' : i === n - 1 ? 'stall_oneway_right' : 'stall_oneway_mid';
      const p = piece(this, 'stall', name, x + i * tile + tile / 2, y + tile * 0.8, tile);
      if (p) c.add(p.setDisplaySize(tile, tile));
    }
    return c;
  }

  private zzz(c: Phaser.GameObjects.Container, x: number, y: number): void {
    const z = this.add.text(x, y, 'z', outlined(40, { color: '#dfe6ff' })).setOrigin(0.5).setAlpha(0);
    c.add(z);
    this.tweens.add({ targets: z, y: y - 120, x: x + 40, alpha: { from: 1, to: 0 }, scale: { from: 0.6, to: 1.4 }, duration: 2200, onComplete: () => z.destroy() });
  }

  private dashed(g: Phaser.GameObjects.Graphics, points: Array<{ x: number; y: number }>): void {
    g.lineStyle(10, 0xb0402a, 1);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const len = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      for (let d = 0; d < len; d += 44) {
        const t0 = d / len;
        const t1 = Math.min(1, (d + 24) / len);
        g.lineBetween(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
      }
    }
  }

  /** Paint the player's name separately so the egg art can be reused for every player. */
  private makeEgg(x: number, y: number, name: string): Phaser.GameObjects.Container {
    // The name written on the egg: smaller for long names, wrapped inside the egg's widest part.
    const size = name.length > 14 ? 24 : name.length > 9 ? 30 : 38;
    const label = this.add.text(0, -118, name, { fontFamily: '"Comic Sans MS", Fredoka, cursive', fontSize: `${size}px`, color: '#3b2352', align: 'center', wordWrap: { width: 130 } }).setOrigin(0.5).setAngle(-8);
    if (this.textures.exists('story:egg')) {
      const egg = this.add.image(0, 0, 'story:egg').setOrigin(0.5, 1).setDisplaySize(203, 237);
      return this.add.container(x, y, [egg, label]);
    }
    const g = this.add.graphics();
    g.fillStyle(0x3b2352).fillEllipse(0, -130, 196, 266);
    g.fillStyle(0xfff6e4).fillEllipse(0, -130, 180, 250);
    g.fillStyle(0xffffff, 0.8).fillEllipse(-40, -190, 40, 60);
    g.fillStyle(0xd9a860, 0.4);
    for (const [dx, dy, r] of [[45, -70, 8], [-50, -60, 6], [30, -200, 6], [-20, -100, 5], [55, -150, 5]] as const) g.fillCircle(dx, dy, r);
    return this.add.container(x, y, [g, label]);
  }
}
