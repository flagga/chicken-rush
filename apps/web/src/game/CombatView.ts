import Phaser from 'phaser';
import type { RaceEvent } from '@chicken-rush/game-core';
import type { GameConfig } from '@chicken-rush/protocol';
import { airRing, ART, dust, feathers, fxKey, iconKey, impact, shards, sparkles, splat } from './fx';
import type { ChickenView } from './render';
import { viewRect } from './view';
import { sfxAt, type Sfx } from '../audio';

/** The colour of each item kind, everywhere (HUD, shop, effects): attack orange, defense blue, utility green. */
export const KIND_COLOR: Record<string, number> = { attack: 0xff7a1a, defense: 0x29b6f6, utility: 0x66bb6a };
/** Frost egg in flight: the egg art tinted icy blue. */
const FROST_TINT = 0x9fd8ff;

/** Sound when a special item is used (the hit itself has its own sounds). */
const ITEM_SOUND: Record<string, Sfx> = {
  egg: 'egg_throw',
  freeze: 'egg_throw',
  shield: 'bubble_on',
  nitro: 'nitro',
  angel_feather: 'airjump_feather',
};

interface Thing {
  id: number;
  x: number;
  y: number;
  item?: string;
}

/**
 * Thrown items in the world and the visible cause → effect of race events, for race and training alike: every item
 * use shows its icon in its kind's colour above the user, hits and blocks happen where you can see them.
 * `viewOf` finds the chicken view of a player id.
 */
export class CombatView {
  private readonly eggs = new Map<number, Phaser.GameObjects.Image | Phaser.GameObjects.Arc>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly config: GameConfig,
    private readonly viewOf: (id: string) => ChickenView | undefined,
  ) {}

  sync(projectiles: Thing[]): void {
    const s = this.scene;
    const egg = (t: Thing) => {
      const o = s.textures.exists(fxKey('egg')) ? s.add.image(t.x, t.y, fxKey('egg')).setScale(ART * 0.8) : s.add.circle(t.x, t.y, 6, 0xfff8e1);
      if (t.item === 'freeze' && o instanceof Phaser.GameObjects.Image) o.setTint(FROST_TINT);
      return o.setDepth(7);
    };
    const live = new Set<number>();
    for (const t of projectiles) {
      live.add(t.id);
      let o = this.eggs.get(t.id);
      if (!o) this.eggs.set(t.id, (o = egg(t)));
      o.setPosition(t.x, t.y).setRotation(s.time.now / 80);
    }
    for (const [id, o] of this.eggs) {
      if (live.has(id)) continue;
      splat(s, o.x, o.y + 8);
      this.play('egg_splat', o.x, o.y, 0.6);
      o.destroy();
      this.eggs.delete(id);
    }
  }

  /** Visual feedback for one race event. */
  onEvent(e: RaceEvent): void {
    if (e.type === 'hit') {
      const target = this.viewOf(e.target);
      if (!target) return;
      const attacker = this.viewOf(e.by);
      target.hit(attacker?.feet);
      // A flap hit also stops the attacker for a moment: the hit feels like it lands.
      if (e.source === 'flap') attacker?.hold(50);
      if (e.source === 'freeze') shards(this.scene, target.feet.x, target.feet.y - 28);
    } else if (e.type === 'blocked') {
      const target = this.viewOf(e.target);
      if (!target) return;
      impact(this.scene, target.feet.x, target.feet.y - 28, KIND_COLOR.defense!);
      sparkles(this.scene, target.feet.x, target.feet.y - 28, 12, 180);
      this.play('shield_block', target.feet.x, target.feet.y);
    } else if (e.type === 'item') {
      const user = this.viewOf(e.id);
      if (!user) return;
      const { x, y } = user.feet;
      const sound = ITEM_SOUND[e.item];
      if (sound) this.play(sound, x, y);
      this.itemBadge(e.item, x, y);
      if (e.item === 'nitro') dust(this.scene, x, y, 0.8);
      else if (e.item === 'angel_feather') {
        feathers(this.scene, x, y, 6);
        airRing(this.scene, x, y + 2);
      }
    }
  }

  /** The used item's icon in a ring of its kind's colour rises above the chicken: everyone sees who used what. */
  private itemBadge(itemId: string, x: number, y: number): void {
    const s = this.scene;
    const kind = this.config.specialItems.find((i) => i.id === itemId)?.category ?? 'utility';
    const ring = s.add.circle(0, 0, 17, 0xffffff, 0.9).setStrokeStyle(3, KIND_COLOR[kind] ?? 0xffffff);
    const parts: Phaser.GameObjects.GameObject[] = [ring];
    if (s.textures.exists(iconKey(itemId))) {
      const icon = s.add.image(0, 0, iconKey(itemId));
      icon.setScale(26 / Math.max(icon.width, icon.height));
      parts.push(icon);
    }
    const badge = s.add.container(x, y - 70, parts).setDepth(9).setScale(0.4);
    s.tweens.chain({ targets: badge, tweens: [{ scale: 1, duration: 160, ease: 'Back.Out' }, { y: y - 100, alpha: 0, delay: 350, duration: 400 }], onComplete: () => badge.destroy() });
  }

  /** Effect sound at a world position, quieter the farther it is from the camera centre. */
  private play(name: Sfx, x: number, y: number, volume = 1): void {
    const v = viewRect(this.scene.cameras.main);
    sfxAt(name, Math.hypot(x - v.cx, y - v.cy), { volume, vary: true });
  }
}
