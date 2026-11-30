import Phaser from 'phaser';
import type { Appearance } from './appearance';
import { gameConfig } from './data';
import { preloadFx } from './fx';
import { ChickenView } from './render';
import { preloadChickenAtlas } from './rig/ChickenRig';

/**
 * Chicken pictures for the web pages (stall book, pecking order, quiz, start line lists): one hidden Phaser game draws
 * any look into a render texture and hands back a PNG data URL. Cached per look, drawn one after another.
 */
const SIZE = 160;
const cache = new Map<string, Promise<string>>();
let scene: Promise<PortraitScene> | null = null;
let queue: Promise<unknown> = Promise.resolve();

class PortraitScene extends Phaser.Scene {
  rt!: Phaser.GameObjects.RenderTexture;
  private onReady!: (s: PortraitScene) => void;
  constructor(onReady: (s: PortraitScene) => void) {
    super('portrait');
    this.onReady = onReady;
  }
  preload(): void {
    preloadChickenAtlas(this);
    preloadFx(this);
  }
  create(): void {
    this.rt = this.add.renderTexture(0, 0, SIZE, SIZE).setOrigin(0).setVisible(false);
    this.onReady(this);
  }
}

function boot(): Promise<PortraitScene> {
  if (!scene) {
    scene = new Promise((resolve) => {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden';
      document.body.appendChild(host);
      new Phaser.Game({ type: Phaser.WEBGL, parent: host, width: SIZE, height: SIZE, transparent: true, banner: false, scene: new PortraitScene(resolve), audio: { noAudio: true } });
    });
  }
  return scene;
}

export interface PortraitOpts {
  /** `celebrate` for winners, `crown` adds the Golden Chicken's gold and crown. */
  pose?: 'idle' | 'celebrate' | 'run';
  golden?: boolean;
  /** Mirror (looking left). */
  flip?: boolean;
}

/** PNG data URL of a chicken with this look (feet at the bottom centre, about 150 px tall). */
export function portrait(look: Appearance, opts: PortraitOpts = {}): Promise<string> {
  const key = JSON.stringify([look.color, look.hair, [...look.equipment].sort(), opts.pose ?? 'idle', !!opts.golden, !!opts.flip]);
  let hit = cache.get(key);
  if (!hit) {
    hit = boot().then((s) => {
      const job = queue.then(
        () =>
          new Promise<string>((resolve) => {
            const view = new ChickenView(s, 0xffffff, 260, undefined, { config: gameConfig, appearance: look });
            const pose = { feetX: SIZE / 2, feetY: SIZE - 6, vx: opts.pose === 'run' ? 200 : 0, vy: 0, facing: (opts.flip ? -1 : 1) as 1 | -1, grounded: true, gliding: false, dead: false, celebrating: opts.pose === 'celebrate', golden: opts.golden };
            // A few frames so the animation has a pose and the pop-in scale has settled.
            for (let i = 0; i < 20; i++) view.update(pose, 1 / 30);
            view.container.setScale(view.container.scaleX * 2, 2);
            view.container.setPosition(SIZE / 2, SIZE - 6);
            s.rt.clear().draw(view.container);
            s.rt.snapshot((img) => {
              view.destroy();
              resolve((img as HTMLImageElement).src);
            });
          }),
      );
      queue = job.catch(() => undefined);
      return job;
    });
    cache.set(key, hit);
  }
  return hit;
}
