import Phaser from 'phaser';
import type { Appearance } from '../appearance';
import { preloadFx, sparkles, stars, uiKey } from '../fx';
import { preloadLevelArt } from '../level/LevelView';
import { preloadChickenAtlas } from '../rig/ChickenRig';
import { outlined } from '../view';
import { cluck, sfx } from '../../audio';
import { backdrop, commonPiece, piece, STAGE, StageChicken } from './stage';

export interface Crowned {
  look: Appearance;
  chickenName: string;
  name: string;
}

const FLOOR = 980;
const PODIUM = { x: STAGE.width / 2, y: FLOOR, width: 900 };
/** Step tops on the podium art (ui_podium.png, 512 × 256): x and y of each place's step in art px. */
const STEPS: Record<1 | 2 | 3, { x: number; y: number }> = { 1: { x: 256, y: 22 }, 2: { x: 92, y: 70 }, 3: { x: 420, y: 106 } };

/**
 * The crowning (docs/UX_PLAN.md §4, Die Krönung): the coronation barn goes dark, a spot finds third and second place
 * hopping onto the podium, a drum roll, and the Golden Chicken climbs into the Golden Nest on the top step — golden,
 * crowned, confetti. About ten seconds; `skip()` jumps to the end. Emits `crown-done`.
 */
export class CrownScene extends Phaser.Scene {
  private podium: Crowned[] = [];
  private crowd: Appearance[] = [];
  private chickens: StageChicken[] = [];
  private dark!: Phaser.GameObjects.Rectangle;
  private finished = false;
  private timers: Phaser.Time.TimerEvent[] = [];
  private placed = new Set<number>();
  private landings = new Map<number, () => void>();
  private skipRequested = false;

  constructor() {
    super('crown');
  }

  init(data: { podium: Crowned[]; crowd: Appearance[] }): void {
    this.podium = data.podium;
    this.crowd = data.crowd;
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this);
    if (!this.textures.exists('hub:bg')) this.load.image('hub:bg', '/art/hub/hub_bg.png');
    if (!this.textures.exists(uiKey('podium'))) this.load.image(uiKey('podium'), '/art/ui/ui_podium.png');
  }

  create(): void {
    if (this.textures.exists('hub:bg')) {
      const barn = this.add.image(STAGE.width / 2, STAGE.height, 'hub:bg').setOrigin(0.5, 1);
      barn.setScale(Math.max(STAGE.width / barn.width, STAGE.height / barn.height));
    } else backdrop(this, 'stall', ['far', 'mid', 'near']);
    for (let i = 0; i < 4; i++) piece(this, 'stall', 'stall_deco_string_lights', 240 + i * 480, 60, 120)?.setOrigin(0.5, 0).setFlipX(i % 2 === 1);
    piece(this, 'stall', 'stall_deco_hay_stand', 230, FLOOR, 240);
    piece(this, 'stall', 'stall_deco_hay_stand', STAGE.width - 230, FLOOR, 240)?.setFlipX(true);
    // The rest of the stall cheers from the hay-bale stands.
    this.crowd.slice(0, 12).forEach((look, i) => {
      const left = i % 2 === 0;
      const c = new StageChicken(this, look, (left ? 120 : STAGE.width - 340) + Math.floor(i / 2) * 44, FLOOR - 150 - (i % 4 < 2 ? 0 : 70), { facing: left ? 1 : -1, scale: 1.6 });
      c.celebrating = true;
      this.chickens.push(c);
    });
    this.add.image(PODIUM.x, PODIUM.y, uiKey('podium')).setOrigin(0.5, 1).setDisplaySize(PODIUM.width, PODIUM.width / 2).setDepth(40);
    const nest = commonPiece(this, 'golden_nest', this.step(1).x, this.step(1).y + 40, 150);
    nest?.setDepth(41);
    this.dark = this.add.rectangle(STAGE.width / 2, STAGE.height / 2, STAGE.width, STAGE.height, 0x0b0820, 0.82).setDepth(50);
    if (this.skipRequested) this.skip();
    else this.run();
  }

  private step(place: 1 | 2 | 3): { x: number; y: number } {
    const s = PODIUM.width / 512;
    return { x: PODIUM.x - PODIUM.width / 2 + STEPS[place].x * s, y: PODIUM.y - PODIUM.width / 2 + STEPS[place].y * s };
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push(this.time.delayedCall(ms, fn));
  }

  private run(): void {
    const [first, second, third] = this.podium;
    if (third) this.later(900, () => this.hop(3, third));
    if (second) this.later(third ? 2800 : 900, () => this.hop(2, second));
    const drum = (second ? 4700 : 1200) + (third && !second ? 1900 : 0);
    this.later(drum, () => {
      for (let i = 0; i < 14; i++) this.later(i * 90, () => sfx('countdown_tick', { volume: 0.25 + i * 0.03, rate: 0.6 }));
    });
    if (first) this.later(drum + 1500, () => this.hop(1, first));
    this.later(drum + (first ? 3800 : 800), () => this.finish());
  }

  /** A spot finds the step, the chicken hops on, its name pops up; place 1 turns golden with a crown. */
  private hop(place: 1 | 2 | 3, who: Crowned): void {
    if (this.placed.has(place)) return;
    this.placed.add(place);
    const s = this.step(place);
    const spot = this.add.pointlight(s.x, s.y - 120, place === 1 ? 0xffd54f : 0xfff3d6, 260, place === 1 ? 0.32 : 0.23).setDepth(51);
    spot.setAlpha(0);
    this.tweens.add({ targets: spot, alpha: 1, duration: 300 });
    const c = new StageChicken(this, who.look, place === 3 ? STAGE.width + 100 : -100, s.y, { facing: place === 3 ? -1 : 1, scale: 2.2 });
    c.view.container.setDepth(60);
    this.chickens.push(c);
    const fromX = c.x;
    // Run in, then one big hop onto the step.
    const land = () => {
      this.landings.delete(place);
      this.tweens.killTweensOf(spot);
      this.tweens.add({ targets: spot, alpha: 0, duration: 500, onComplete: () => spot.destroy() });
      c.x = s.x;
      c.y = s.y;
      c.vx = 0;
      c.grounded = true;
      c.face(place === 3 ? -1 : 1);
      c.celebrating = true;
      cluck(0.8);
      const name = this.add.text(s.x, s.y + 30, who.chickenName, outlined(34)).setOrigin(0.5, 0).setDepth(61).setScale(0);
      this.tweens.add({ targets: name, scale: 1, duration: 300, ease: 'Back.Out' });
      if (place === 1) this.crownWinner(c, s);
      else sparkles(this, s.x, s.y - 80, 14, 200);
    };
    if (this.finished) {
      land();
      return;
    }
    const hop = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        c.x = Phaser.Math.Linear(fromX, s.x, t);
        c.y = s.y - Math.sin(t * Math.PI) * (t > 0.6 ? 160 : 30);
        c.vx = t < 1 ? 300 * (place === 3 ? -1 : 1) : 0;
        c.grounded = t > 0.98;
      },
      onComplete: land,
    });
    this.landings.set(place, () => {
      hop.stop();
      land();
    });
  }

  private crownWinner(c: StageChicken, s: { x: number; y: number }): void {
    c.golden = true;
    this.cameras.main.flash(400, 255, 230, 150);
    this.tweens.add({ targets: this.dark, alpha: 0.15, duration: 900 });
    sfx('finish_fanfare', { volume: 0.9 });
    sfx('crowd_cheer', { volume: 0.7 });
    stars(this, s.x, s.y - 140, 10);
    for (let i = 0; i < 6; i++) this.later(i * 250, () => sparkles(this, s.x + Phaser.Math.Between(-160, 160), s.y - Phaser.Math.Between(60, 260), 12, 260));
    const statue = commonPiece(this, 'golden_statue', s.x + 120, s.y + 24, 96);
    statue?.setDepth(40.5).setAlpha(0);
    if (statue) this.tweens.add({ targets: statue, alpha: 1, duration: 600 });
  }

  /** Jump to the end: all three on the podium, the winner golden. */
  skip(): void {
    if (this.finished) return;
    if (!this.dark) {
      this.skipRequested = true;
      return;
    }
    this.timers.forEach((t) => t.remove());
    const [first, second, third] = this.podium;
    this.finished = true;
    for (const land of this.landings.values()) land();
    if (third) this.hop(3, third);
    if (second) this.hop(2, second);
    if (first) this.hop(1, first);
    this.dark.setAlpha(0.15);
    this.finish();
  }

  private finish(): void {
    this.finished = true;
    this.tweens.add({ targets: this.dark, alpha: 0.15, duration: 600 });
    this.game.events.emit('crown-done');
  }

  override update(_t: number, ms: number): void {
    for (const c of this.chickens) c.update(Math.min(ms / 1000, 0.05));
  }
}
