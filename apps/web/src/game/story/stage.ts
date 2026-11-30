import Phaser from 'phaser';
import { COMMON_ART } from '@chicken-rush/protocol';
import type { Appearance } from '../appearance';
import { gameConfig } from '../data';
import { bgKey, key } from '../level/LevelView';
import { ChickenView } from '../render';

/**
 * Helpers for the story scenes (legend, stall, start line, crowning): full-canvas pictures (1920 × 1080, zoom 1)
 * built from the level art, with chickens drawn by the game's renderer at picture size.
 */
export const STAGE = { width: 1920, height: 1080 };
/** Chickens in the story pictures are drawn this much larger than in the race. */
export const CHICKEN_SCALE = 2.6;

/** Background layers of a world (far → near), filling the stage, optionally tinted (night). */
export function backdrop(scene: Phaser.Scene, world: string, layers: string[] = ['far', 'mid', 'near'], tint?: number): Phaser.GameObjects.Image[] {
  return layers
    .filter((l) => scene.textures.exists(bgKey(world, l)))
    .map((l, i) => {
      const img = scene.add.image(STAGE.width / 2, STAGE.height / 2, bgKey(world, l)).setDisplaySize(STAGE.width, STAGE.height).setDepth(-10 + i);
      if (tint !== undefined) img.setTint(tint);
      return img;
    });
}

/** A piece of level art (atlas frame) at picture size; `h` in stage px, keeps the aspect ratio. */
export function piece(scene: Phaser.Scene, folder: string, name: string, x: number, y: number, h: number): Phaser.GameObjects.Image | null {
  const tex = key(folder);
  if (!scene.textures.exists(tex) || !scene.textures.get(tex).has(name)) return null;
  const img = scene.add.image(x, y, tex, name).setOrigin(0.5, 1);
  return img.setScale(h / img.height);
}

export const commonPiece = (scene: Phaser.Scene, name: string, x: number, y: number, h: number) => piece(scene, COMMON_ART, name, x, y, h);

/** A chicken standing at (x, y) (feet), drawn large; `update` it every frame with the same arguments. */
export class StageChicken {
  readonly view: ChickenView;
  private facing: 1 | -1;
  constructor(
    scene: Phaser.Scene,
    look: Appearance,
    public x: number,
    public y: number,
    opts: { facing?: 1 | -1; name?: string; local?: boolean; scale?: number } = {},
  ) {
    this.view = new ChickenView(scene, 0xffffff, 260, opts.name, { config: gameConfig, appearance: look }, { local: opts.local });
    this.facing = opts.facing ?? 1;
    this.scale = opts.scale ?? CHICKEN_SCALE;
  }
  scale: number;
  vx = 0;
  celebrating = false;
  golden = false;
  /** Light of the picture (moonlight etc.), multiplied over the chicken. */
  set shade(color: number | null) {
    this.view.rig.shade = color;
  }
  grounded = true;
  vy = 0;
  face(dir: 1 | -1): void {
    this.facing = dir;
  }
  update(dt: number): void {
    this.view.size = this.scale;
    this.view.update({ feetX: this.x, feetY: this.y, vx: this.vx, vy: this.vy, facing: this.facing, grounded: this.grounded, gliding: false, dead: false, celebrating: this.celebrating, golden: this.golden }, dt);
    this.view.container.setScale(this.view.container.scaleX * this.scale, this.view.container.scaleY * this.scale);
  }
  destroy(): void {
    this.view.destroy();
  }
}
