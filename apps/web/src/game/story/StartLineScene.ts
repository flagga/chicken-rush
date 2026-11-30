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

const FLOOR = 865;
const LINE_X = 1380;
const SCALE = 2.3;
const YARD = 'startline:yard';

/**
 * The start line (docs/UX_PLAN.md §4): the yard in front of the barn door with a chalk line. Chickens that are ready
 * stand in a row at the line; the others peck around further back. Changing "ready" makes your chicken walk there.
 */
export class StartLineScene extends Phaser.Scene {
  private runners = new Map<number, { c: StageChicken; ready: boolean; target: { x: number; y: number }; label: Phaser.GameObjects.Text; peck: number }>();
  private initial: Runner[] = [];
  private drawn = false;

  constructor() {
    super('startline');
  }

  init(data: { runners: Runner[]; drawn: boolean }): void {
    this.initial = data.runners;
    this.drawn = data.drawn;
  }

  preload(): void {
    preloadChickenAtlas(this);
    if (this.drawn) this.load.image(YARD, '/art/hub/startline_bg.png');
    else preloadLevelArt(this);
    preloadFx(this);
  }

  create(): void {
    if (this.textures.exists(YARD)) {
      this.add.image(0, 0, YARD).setOrigin(0).setDisplaySize(STAGE.width, STAGE.height).setDepth(-10);
    } else {
      this.drawFallbackYard();
    }
    const chalk = this.add.graphics().setDepth(-1);
    chalk.lineStyle(9, 0xfff8e7, 0.86);
    const chalkTop = this.textures.exists(YARD) ? FLOOR - 110 : FLOOR - 40;
    for (let y = chalkTop; y < STAGE.height; y += 34) {
      chalk.lineBetween(LINE_X + (y - FLOOR) * 0.32, y, LINE_X + (y + 22 - FLOOR) * 0.32, y + 22);
    }
    this.sync(this.initial);
    this.game.events.emit('startline-ready');
  }

  private drawFallbackYard(): void {
    this.cameras.main.setBackgroundColor('#efd9a0');
    backdrop(this, 'stall', ['far', 'mid']);
    const ground = this.add.graphics().setDepth(-3);
    ground.fillStyle(0xc99a5b).fillRect(0, FLOOR - 40, STAGE.width, STAGE.height - FLOOR + 40);
    ground.fillStyle(0xb5874a).fillRect(0, FLOOR - 40, STAGE.width, 12);
    piece(this, 'stall', 'stall_deco_barn_door', 1700, FLOOR - 20, 520)?.setDepth(-2);
    piece(this, 'stall', 'stall_deco_hay_stand', 230, FLOOR - 20, 200)?.setDepth(-2);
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
    const spacing = Math.min(92, (LINE_X - 220) / Math.max(1, Math.ceil(ready.length / 2) - 1));
    ready.forEach((r, i) => {
      const e = this.runners.get(r.id)!;
      const rank = i % 2;
      e.target = { x: LINE_X - 70 - Math.floor(i / 2) * spacing - rank * 30, y: FLOOR + 20 + rank * 70 };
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
      e.label.setPosition(c.x, c.y - 60 * c.scale);
    }
  }
}
