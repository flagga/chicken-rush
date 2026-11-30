import Phaser from 'phaser';
import type { Appearance } from '../appearance';
import { preloadFx, sparkles } from '../fx';
import { preloadLevelArt } from '../level/LevelView';
import { preloadChickenAtlas } from '../rig/ChickenRig';
import { outlined } from '../view';
import { backdrop, piece, STAGE, StageChicken } from './stage';

export interface Runner {
  id: number;
  look: Appearance;
  label: string;
  ready: boolean;
  me: boolean;
}

const FLOOR = 900;
const LINE_X = 1380;
const SCALE = 2.3;

/**
 * The start line (docs/UX_PLAN.md §4): the yard in front of the barn door with a chalk line. Chickens that are ready
 * stand in a row at the line; the others peck around further back. Changing "ready" makes your chicken walk there.
 */
export class StartLineScene extends Phaser.Scene {
  private runners = new Map<number, { c: StageChicken; ready: boolean; target: { x: number; y: number }; label: Phaser.GameObjects.Text; peck: number }>();
  private initial: Runner[] = [];

  constructor() {
    super('startline');
  }

  init(data: { runners: Runner[] }): void {
    this.initial = data.runners;
  }

  preload(): void {
    preloadChickenAtlas(this);
    preloadLevelArt(this);
    preloadFx(this);
  }

  create(): void {
    backdrop(this, 'stall', ['far', 'mid']);
    // The yard: a strip of ground, the barn door the race starts through, the chalk line.
    const g = this.add.graphics().setDepth(-3);
    g.fillStyle(0xc99a5b).fillRect(0, FLOOR - 40, STAGE.width, STAGE.height - FLOOR + 40);
    g.fillStyle(0xb5874a).fillRect(0, FLOOR - 40, STAGE.width, 12);
    piece(this, 'stall', 'stall_deco_barn_door', 1700, FLOOR - 20, 520)?.setDepth(-2);
    piece(this, 'stall', 'stall_deco_hay_stand', 230, FLOOR - 20, 200)?.setDepth(-2);
    piece(this, 'stall', 'stall_deco_string_lights', 900, 120, 120)?.setOrigin(0.5, 0).setDepth(-2);
    const chalk = this.add.graphics().setDepth(-1);
    chalk.lineStyle(14, 0xffffff, 0.9);
    for (let y = FLOOR - 40; y < STAGE.height; y += 44) chalk.lineBetween(LINE_X + (y - FLOOR) * 0.25, y, LINE_X + (y + 24 - FLOOR) * 0.25, y + 24);
    this.add.text(LINE_X + 40, FLOOR - 230, '🏁', { fontSize: '90px' }).setOrigin(0.5).setDepth(-1);
    this.sync(this.initial);
    this.game.events.emit('startline-ready');
  }

  /** New ready states from the lobby: chickens walk to the line or back into the yard. */
  sync(runners: Runner[]): void {
    const ready = runners.filter((r) => r.ready);
    const idle = runners.filter((r) => !r.ready);
    for (const r of runners) {
      let entry = this.runners.get(r.id);
      if (!entry) {
        const c = new StageChicken(this, r.look, Phaser.Math.Between(150, 900), FLOOR + Phaser.Math.Between(0, 120), { local: r.me, scale: SCALE * (r.me ? 1.05 : 1) });
        if (r.me) c.view.showArrow(true);
        const label = this.add.text(0, 0, r.label, outlined(24)).setOrigin(0.5, 1).setDepth(30).setVisible(r.me);
        entry = { c, ready: r.ready, target: { x: c.x, y: c.y }, label, peck: Math.random() * 3 };
        this.runners.set(r.id, entry);
      }
      if (r.ready && !entry.ready) sparkles(this, entry.c.x, entry.c.y - 100, 10, 160);
      entry.ready = r.ready;
    }
    // Ready: in a row along the line (two ranks when many). Not ready: scattered in the yard behind.
    ready.forEach((r, i) => {
      const e = this.runners.get(r.id)!;
      const rank = i % 2;
      e.target = { x: LINE_X - 70 - Math.floor(i / 2) * 64 - rank * 30, y: FLOOR + 20 + rank * 70 };
    });
    idle.forEach((r) => {
      const e = this.runners.get(r.id)!;
      if (e.target.x > LINE_X - 400) e.target = { x: Phaser.Math.Between(120, LINE_X - 520), y: FLOOR + Phaser.Math.Between(0, 120) };
    });
    for (const [id, e] of this.runners) {
      if (!runners.some((r) => r.id === id)) {
        e.c.destroy();
        e.label.destroy();
        this.runners.delete(id);
      }
    }
  }

  override update(_t: number, ms: number): void {
    const dt = Math.min(ms / 1000, 0.05);
    for (const e of this.runners.values()) {
      const c = e.c;
      const dx = e.target.x - c.x;
      const dy = e.target.y - c.y;
      const speed = e.ready ? 420 : 160;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        const d = Math.hypot(dx, dy);
        c.x += (dx / d) * Math.min(d, speed * dt);
        c.y += (dy / d) * Math.min(d, speed * dt);
        c.vx = Math.sign(dx) * speed;
        if (Math.abs(dx) > 2) c.face(dx < 0 ? -1 : 1);
      } else {
        c.vx = 0;
        if (e.ready) c.face(1);
        else if ((e.peck -= dt) <= 0) {
          // Pecking around in the yard.
          e.peck = Phaser.Math.FloatBetween(2, 5);
          e.target = { x: Phaser.Math.Clamp(c.x + Phaser.Math.Between(-200, 200), 120, LINE_X - 520), y: FLOOR + Phaser.Math.Between(0, 120) };
        }
      }
      c.view.container.setDepth(5 + c.y / 1000);
      c.update(dt);
      e.label.setPosition(c.x, c.y - 72 * SCALE - 30);
    }
  }
}
