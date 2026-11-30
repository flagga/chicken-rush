import Phaser from 'phaser';
import type { RaceEvent } from '@chicken-rush/game-core';
import { ART, dust, explosion, feathers, fxKey, shards, sparkles, splat } from './fx';
import type { ChickenView } from './render';
import { viewRect } from './view';
import { cluck, sfxAt, type Sfx } from '../audio';

/** Sound when a special item is used (the hit itself has its own sounds). */
const ITEM_SOUND: Record<string, Sfx> = {
  egg: 'egg_throw',
  cluck_bomb: 'explosion',
  freeze: 'freeze',
  bubble: 'bubble_on',
  shield: 'bubble_on',
  parachute: 'parachute',
  nitro: 'nitro',
  feather_storm: 'wind',
  angel_feather: 'airjump_feather',
  power_flap: 'flap',
};

interface Thing {
  id: number;
  x: number;
  y: number;
}

/**
 * Items in the world (flying eggs, banana peels) and the effects of race events (hits, blocks, item use) for race and
 * training alike. `viewOf` finds the chicken view of a player id; the own chicken gets camera feedback.
 */
export class CombatView {
  private readonly eggs = new Map<number, Phaser.GameObjects.Image | Phaser.GameObjects.Arc>();
  private readonly peels = new Map<number, Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly viewOf: (id: string) => ChickenView | undefined,
  ) {}

  sync(projectiles: Thing[], traps: Thing[]): void {
    const s = this.scene;
    const egg = (t: Thing) => (s.textures.exists(fxKey('egg')) ? s.add.image(t.x, t.y, fxKey('egg')).setScale(ART * 0.8) : s.add.circle(t.x, t.y, 6, 0xfff8e1)).setDepth(7);
    const peel = (t: Thing) => (s.textures.exists(fxKey('banana_peel')) ? s.add.image(t.x, t.y + 12, fxKey('banana_peel')).setOrigin(0.5, 1).setScale(ART) : s.add.ellipse(t.x, t.y + 6, 24, 10, 0xffeb3b)).setDepth(4);
    this.syncMap(this.eggs, projectiles, egg, (o, t) => o.setPosition(t.x, t.y).setRotation(this.scene.time.now / 80), (o) => {
      splat(this.scene, o.x, o.y + 8);
      this.play('egg_splat', o.x, o.y, 0.6);
    });
    this.syncMap(this.peels, traps, peel, () => {}, (o) => {
      this.play('slip', o.x, o.y);
      this.scene.tweens.add({ targets: o, y: o.y - 40, angle: 360, alpha: 0, duration: 400, onComplete: () => o.destroy() });
      return true;
    });
  }

  private syncMap<T extends Phaser.GameObjects.Image | Phaser.GameObjects.Arc | Phaser.GameObjects.Ellipse>(store: Map<number, T>, items: Thing[], create: (t: Thing) => T, move: (o: T, t: Thing) => void, gone: (o: T) => void | boolean): void {
    const live = new Set<number>();
    for (const t of items) {
      live.add(t.id);
      let o = store.get(t.id);
      if (!o) store.set(t.id, (o = create(t)));
      move(o, t);
    }
    for (const [id, o] of store) {
      if (live.has(id)) continue;
      // `gone` may animate the object away itself (returns true), otherwise it disappears now.
      if (gone(o) !== true) o.destroy();
      store.delete(id);
    }
  }

  /** Visual feedback for one race event. */
  onEvent(e: RaceEvent): void {
    if (e.type === 'hit') {
      const target = this.viewOf(e.target);
      if (!target) return;
      target.hit();
      if (e.source === 'egg') splat(this.scene, target.feet.x, target.feet.y);
      if (e.source === 'rope') this.play('rope_boing', target.feet.x, target.feet.y);
    } else if (e.type === 'blocked') {
      const target = this.viewOf(e.target);
      if (!target) return;
      sparkles(this.scene, target.feet.x, target.feet.y - 28, 12, 180);
      this.play('shield_block', target.feet.x, target.feet.y);
    } else if (e.type === 'item') {
      const user = this.viewOf(e.id);
      if (!user) return;
      const { x, y } = user.feet;
      const sound = ITEM_SOUND[e.item];
      if (sound) this.play(sound, x, y);
      if (e.item === 'corn') cluck(0.6);
      if (e.item === 'cluck_bomb') explosion(this.scene, x, y - 24, this.near(x, y));
      else if (e.item === 'feather_storm') feathers(this.scene, x, y - 30, 16);
      else if (e.item === 'freeze') shards(this.scene, x, y - 28);
      else if (e.item === 'nitro') dust(this.scene, x, y, 0.8);
      else if (e.item === 'corn' || e.item === 'bubble' || e.item === 'shield' || e.item === 'angel_feather') sparkles(this.scene, x, y - 28, 8, 120);
    }
  }

  /** Effect sound at a world position, quieter the farther it is from the camera centre. */
  private play(name: Sfx, x: number, y: number, volume = 1): void {
    const v = viewRect(this.scene.cameras.main);
    sfxAt(name, Math.hypot(x - v.cx, y - v.cy), { volume, vary: true });
  }

  /** Within the visible area (plus a margin): loud effects shake the camera only then. */
  private near(x: number, y: number): boolean {
    const v = viewRect(this.scene.cameras.main);
    return x > v.left - 100 && x < v.right + 100 && y > v.top - 100 && y < v.bottom + 100;
  }
}
