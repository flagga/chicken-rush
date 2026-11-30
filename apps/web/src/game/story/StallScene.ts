import Phaser from 'phaser';
import { COMMON_ART } from '@chicken-rush/protocol';
import type { Appearance } from '../appearance';
import { preloadFx, sparkles } from '../fx';
import { key, preloadLevelArt } from '../level/LevelView';
import { preloadChickenAtlas } from '../rig/ChickenRig';
import { outlined } from '../view';
import { cluck } from '../../audio';
import { backdrop, piece, STAGE, StageChicken } from './stage';
import type { PlaceId } from '../../story/places';

/** A place in the stall: its spot on the floor, its icon and name for the sign. */
export interface StallSpot {
  id: PlaceId;
  x: number;
  icon: string;
  name: string;
}

export interface StallState {
  next: PlaceId | null;
  closed: Partial<Record<PlaceId, string>>;
}

export interface StallSetup {
  me: Appearance;
  others: Array<{ id: number; look: Appearance; label: string }>;
  oma: Appearance;
  spots: StallSpot[];
  state: StallState;
  /** Delivered hub art (hub/hub_<name>.png) to use instead of the composed placeholders. */
  drawn: string[];
}

const FLOOR = 930;
const CHICK = 1.9;

/**
 * The stall (docs/UX_PLAN.md §4): the hub of the website as a picture. Every place is a thing in the stall; clicking
 * one makes the own chicken walk there (≤ 0.6 s) and opens it (event `go`). The stall mates wander, peck and cluck;
 * the place that is next glows and Oma stands beside it. Until the hub art is drawn, the places are composed from the
 * stall's level art.
 */
export class StallScene extends Phaser.Scene {
  private setup!: StallSetup;
  private me!: StageChicken;
  private oma!: StageChicken;
  private others: Array<{ c: StageChicken; target: number; wait: number; label: Phaser.GameObjects.Text }> = [];
  private props = new Map<PlaceId, { box: Phaser.GameObjects.Container; glow: Phaser.GameObjects.PointLight; lock: Phaser.GameObjects.Text; image?: Phaser.GameObjects.Image; bounce?: Phaser.Tweens.Tween }>();
  private walking: { to: number; speed: number; place: PlaceId } | null = null;
  private clock!: Phaser.GameObjects.Graphics;

  constructor() {
    super('stall');
  }

  init(data: { setup: StallSetup }): void {
    this.setup = data.setup;
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this);
    for (const name of this.setup.drawn) this.load.image(`hub:${name}`, `/art/hub/hub_${name}.png`);
  }

  create(): void {
    const W = STAGE.width;
    if (this.textures.exists('hub:bg')) {
      const bg = this.add.image(W / 2, STAGE.height / 2, 'hub:bg').setDepth(-10);
      bg.setScale(Math.max(W / bg.width, STAGE.height / bg.height));
    } else {
      backdrop(this, 'stall', ['far', 'mid', 'near']);
      this.floor();
    }
    this.decorate();
    for (const spot of this.setup.spots) this.buildProp(spot);
    this.buildLegendShelf();
    this.buildClock();

    // The stall mates wander about; the own chicken stands in the middle with the arrow.
    this.setup.others.forEach((o, i) => {
      const x = Phaser.Math.Between(120, W - 120);
      const c = new StageChicken(this, o.look, x, FLOOR + 10 + (i % 4) * 14, { facing: Math.random() < 0.5 ? 1 : -1, scale: CHICK * 0.92 });
      c.view.container.setDepth(5 + c.y / 1000);
      const label = this.add.text(x, c.y - 150, o.label, outlined(26)).setOrigin(0.5, 1).setDepth(20).setVisible(false);
      const hit = this.add.zone(x, c.y - 70, 110, 150).setInteractive({ useHandCursor: false });
      hit.on('pointerover', () => label.setVisible(true));
      hit.on('pointerout', () => label.setVisible(false));
      c.view.container.setData('hit', hit);
      this.others.push({ c, target: x, wait: Phaser.Math.FloatBetween(0, 3), label });
    });
    this.oma = new StageChicken(this, this.setup.oma, -200, FLOOR + 6, { facing: 1, scale: CHICK });
    this.me = new StageChicken(this, this.setup.me, W / 2, FLOOR + 40, { local: true, scale: CHICK * 1.05 });
    this.me.view.showArrow(true);
    this.me.view.container.setDepth(7);
    this.applyState(this.setup.state);
    this.game.events.emit('stall-ready');
  }

  /** New "what's next" / closed places from the page (event phase changed). */
  applyState(state: StallState): void {
    this.setup.state = state;
    for (const [id, p] of this.props) {
      const closed = !!state.closed[id];
      const next = state.next === id;
      p.lock.setVisible(closed);
      p.box.setAlpha(closed ? 0.55 : 1);
      if (id === 'start' && p.image && this.textures.exists('hub:barn_door_open')) {
        p.image.setTexture(closed ? 'hub:barn_door' : 'hub:barn_door_open');
      }
      p.glow.setVisible(next);
      p.bounce?.stop();
      p.box.y = 0;
      if (next) p.bounce = this.tweens.add({ targets: p.box, y: -12, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    // Oma walks over to the place that is next (or back to her corner).
    const spot = this.setup.spots.find((s) => s.id === state.next);
    this.oma.x = spot ? spot.x - 150 : 90;
    this.oma.face(1);
  }

  override update(_t: number, ms: number): void {
    const dt = Math.min(ms / 1000, 0.05);
    for (const o of this.others) this.wander(o, dt);
    if (this.walking) {
      const w = this.walking;
      const d = w.to - this.me.x;
      const step = Math.sign(d) * Math.min(Math.abs(d), w.speed * dt);
      this.me.x += step;
      this.me.vx = step / dt;
      this.me.face(d < 0 ? -1 : 1);
      if (Math.abs(d) < 2) {
        this.walking = null;
        this.me.vx = 0;
        this.game.events.emit('go', w.place);
      }
    }
    this.me.update(dt);
    this.oma.update(dt);
    this.drawClock();
  }

  private wander(o: (typeof this.others)[number], dt: number): void {
    const c = o.c;
    if (o.wait > 0) {
      o.wait -= dt;
      c.vx = 0;
      if (o.wait <= 0) o.target = Phaser.Math.Clamp(c.x + Phaser.Math.Between(-420, 420), 80, STAGE.width - 80);
    } else {
      const d = o.target - c.x;
      const speed = 110;
      c.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
      c.vx = Math.sign(d) * speed;
      c.face(d < 0 ? -1 : 1);
      if (Math.abs(d) < 2) {
        o.wait = Phaser.Math.FloatBetween(1.5, 5);
        // Now and then someone clucks (quietly, the stall is busy).
        if (Math.random() < 0.15) cluck(0.15);
      }
    }
    c.update(dt);
    o.label.setPosition(c.x, c.y - 150);
    (c.view.container.getData('hit') as Phaser.GameObjects.Zone).setPosition(c.x, c.y - 70);
  }

  private go(spot: StallSpot): void {
    if (this.setup.state.closed[spot.id]) {
      this.cameras.main.shake(120, 0.003);
      return;
    }
    const dist = Math.abs(spot.x - this.me.x);
    this.walking = { to: spot.x, speed: Math.max(500, dist / 0.6), place: spot.id };
  }

  private floor(): void {
    const tex = key('stall');
    if (!this.textures.exists(tex)) return;
    const tile = 96;
    for (let x = 0; x < STAGE.width + tile; x += tile) {
      this.add.image(x, FLOOR + 30, tex, x / tile % 2 ? 'stall_ground_top_2' : 'stall_ground_top').setOrigin(0, 0).setDisplaySize(tile, tile).setDepth(-2);
      for (let y = FLOOR + 30 + tile; y < STAGE.height; y += tile) this.add.image(x, y, tex, 'stall_ground_fill').setOrigin(0, 0).setDisplaySize(tile, tile).setDepth(-2);
    }
  }

  private decorate(): void {
    const lights = [0, 1, 2, 3].map((i) => piece(this, 'stall', 'stall_deco_string_lights', 240 + i * 480, 170, 120));
    lights.forEach((l, i) => l?.setOrigin(0.5, 0).setFlipX(i % 2 === 1).setDepth(-3));
    piece(this, 'stall', 'stall_deco_cobweb', 60, 150, 130)?.setDepth(-3);
    piece(this, 'stall', 'stall_deco_hay_pile', 980, FLOOR + 40, 70)?.setDepth(-1);
  }

  /** One place: drawn hub art if delivered, otherwise composed from stall pieces; a sign with icon and name above. */
  private buildProp(spot: StallSpot): void {
    const box = this.add.container(0, 0).setDepth(1);
    const x = spot.x;
    const add = (o: Phaser.GameObjects.GameObject | null) => o && box.add(o);
    const art = HUB_ART[spot.id];
    let top = FLOOR - 220;
    let image: Phaser.GameObjects.Image | undefined;
    if (art && this.textures.exists(`hub:${art}`)) {
      image = this.add.image(x, FLOOR + 40, `hub:${art}`).setOrigin(0.5, 1);
      image.setScale(Math.min(1, 216 / image.width, 380 / image.height));
      top = FLOOR + 40 - image.displayHeight;
      add(image);
    } else top = this.placeholder(spot.id, x, add);
    // The sign: an icon on the wooden board, the name underneath.
    const sign = this.textures.exists(key(COMMON_ART)) && this.textures.get(key(COMMON_ART)).has('sign_board') ? this.add.image(x, top - 20, key(COMMON_ART), 'sign_board').setOrigin(0.5, 1).setDisplaySize(170, 110) : null;
    add(sign);
    add(this.add.text(x, top - 75, spot.icon, { fontSize: '52px' }).setOrigin(0.5));
    add(this.add.text(x, top - 4, spot.name, outlined(28)).setOrigin(0.5, 0));
    const glow = this.add.pointlight(x, top - 40, 0xffc83d, 220, 0.45).setDepth(0).setVisible(false);
    this.tweens.add({ targets: glow, intensity: 0.7, duration: 700, yoyo: true, repeat: -1 });
    const lock = this.add.text(x, top - 75, '🔒', { fontSize: '60px' }).setOrigin(0.5).setDepth(2).setVisible(false);
    const zone = this.add.zone(x, (top - 140 + FLOOR + 40) / 2, 230, FLOOR + 180 - top).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => !this.setup.state.closed[spot.id] && this.tweens.add({ targets: box, scale: 1.0, y: -6, duration: 120 }));
    zone.on('pointerout', () => this.setup.state.next !== spot.id && this.tweens.add({ targets: box, y: 0, duration: 120 }));
    zone.on('pointerdown', () => {
      sparkles(this, x, top, 8, 160);
      this.go(spot);
    });
    this.props.set(spot.id, { box, glow, lock, image });
  }

  private buildLegendShelf(): void {
    if (!this.textures.exists('hub:shelf')) return;
    const shelf = this.add.image(170, 432, 'hub:shelf').setOrigin(0.5, 1).setDepth(1);
    shelf.setScale(Math.min(146 / shelf.width, 170 / shelf.height)).setInteractive({ useHandCursor: true });
    const label = this.add.text(shelf.x, shelf.y + 8, 'Die Legende', outlined(26)).setOrigin(0.5, 0).setDepth(1).setVisible(false);
    shelf.on('pointerover', () => label.setVisible(true));
    shelf.on('pointerout', () => label.setVisible(false));
    shelf.on('pointerdown', () => this.game.events.emit('legend'));
  }

  /** The composed stand-in for each place (until hub art is drawn); returns the top of the thing (sign goes above). */
  private placeholder(id: PlaceId, x: number, add: (o: Phaser.GameObjects.GameObject | null) => void): number {
    const p = (name: string, px: number, h: number, y = FLOOR + 40) => piece(this, 'stall', name, px, y, h);
    switch (id) {
      case 'book': {
        add(p('stall_crate', x, 150));
        add(this.add.text(x, FLOOR - 130, '📖', { fontSize: '96px' }).setOrigin(0.5, 0.5));
        return FLOOR - 190;
      }
      case 'gossip': {
        add(p('stall_haybale', x - 70, 130));
        add(p('stall_haybale', x + 70, 130));
        add(this.add.text(x, FLOOR - 160, '💬', { fontSize: '80px' }).setOrigin(0.5));
        return FLOOR - 210;
      }
      case 'ladder': {
        add(p('stall_deco_chicken_ladder', x, 330));
        return FLOOR - 300;
      }
      case 'mirror': {
        const g = this.add.graphics();
        g.fillStyle(0x7a4520).fillEllipse(x, FLOOR - 120, 170, 260);
        g.fillStyle(0xd7ecfa).fillEllipse(x, FLOOR - 120, 140, 230);
        g.fillStyle(0xffffff, 0.6).fillEllipse(x - 30, FLOOR - 170, 30, 70);
        g.fillStyle(0x7a4520).fillRect(x - 40, FLOOR + 10, 80, 30);
        add(g);
        return FLOOR - 260;
      }
      case 'shop': {
        add(p('stall_crate', x - 90, 120));
        add(p('stall_feedsack', x + 20, 170));
        add(p('stall_crate', x + 110, 110));
        add(p('stall_crate', x + 110, 90, FLOOR - 70));
        add(this.add.text(x - 90, FLOOR - 130, '🥚🥚', { fontSize: '40px' }).setOrigin(0.5));
        return FLOOR - 200;
      }
      case 'gym': {
        add(p('stall_deco_barn_door', x, 300));
        add(this.add.text(x, FLOOR - 120, '🏋️', { fontSize: '70px' }).setOrigin(0.5));
        return FLOOR - 270;
      }
      case 'start': {
        add(p('stall_deco_barn_door', x, 430));
        add(p('stall_deco_hay_pile', x - 150, 60));
        add(p('stall_deco_hay_pile', x + 150, 60));
        return FLOOR - 400;
      }
      case 'yard': {
        add(p('stall_deco_hay_pile', x, 90));
        add(p('stall_haybale', x + 40, 110));
        add(this.add.text(x - 30, FLOOR - 90, '🌾', { fontSize: '90px' }).setOrigin(0.5));
        return FLOOR - 170;
      }
      default:
        return FLOOR - 160;
    }
  }

  private buildClock(): void {
    if (this.textures.exists('hub:clock')) {
      this.add.image(STAGE.width / 2, 300, 'hub:clock').setDisplaySize(156, 156).setDepth(-2);
      this.clock = this.add.graphics().setDepth(-1);
      return;
    }
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(0x7a4520).fillCircle(STAGE.width / 2, 300, 74);
    g.fillStyle(0xfff8e7).fillCircle(STAGE.width / 2, 300, 62);
    g.fillStyle(0x3b2352);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillCircle(STAGE.width / 2 + Math.sin(a) * 50, 300 - Math.cos(a) * 50, i % 3 ? 3 : 6);
    }
    this.clock = this.add.graphics().setDepth(-1);
  }

  private drawClock(): void {
    const d = new Date();
    const cx = STAGE.width / 2;
    const cy = 300;
    const hand = (frac: number, len: number, w: number) => {
      const a = frac * Math.PI * 2;
      this.clock.lineStyle(w, 0x3b2352).lineBetween(cx, cy, cx + Math.sin(a) * len, cy - Math.cos(a) * len);
    };
    this.clock.clear();
    hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12, 30, 8);
    hand((d.getMinutes() + d.getSeconds() / 60) / 60, 46, 5);
    this.clock.fillStyle(0xe53935).fillCircle(cx, cy, 6);
  }
}

/** Hub art file per place (hub/hub_<name>.png, docs/UX_PLAN.md §7). */
const HUB_ART: Partial<Record<PlaceId, string>> = {
  book: 'book',
  gossip: 'bench',
  ladder: 'ladder',
  shop: 'shop',
  gym: 'gym',
  mirror: 'mirror',
  yard: 'gate',
  start: 'barn_door',
};
