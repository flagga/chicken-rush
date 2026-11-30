import type Phaser from 'phaser';
import type { CompiledLevel } from '@chicken-rush/game-core';
import { screenLayer, textStyle, VIEW } from '../view';

type Level = CompiledLevel['level'];

const THEMES = {
  buero: { name: 'Cyberhouse', frame: 0x28738c, paper: 0xe7fbff, ink: '#163a4e' },
  stall: { name: 'Hühnerstall', frame: 0x784427, paper: 0xffe6b7, ink: '#482a23' },
  aquarium: { name: 'Aquarium', frame: 0x218b8a, paper: 0xddffef, ink: '#174452' },
  weltall: { name: 'Weltall', frame: 0x554ba2, paper: 0xe5edff, ink: '#28214d' },
  freistadt: { name: 'Freistadt', frame: 0x84532f, paper: 0xffecc9, ink: '#43271f' },
  comic: { name: 'Heldinnen', frame: 0x79418b, paper: 0xffe5a3, ink: '#422650' },
  finale: { name: 'the Golden Nest', frame: 0xa66420, paper: 0xffedb5, ink: '#542d24' },
} as const;

type Theme = keyof typeof THEMES;
const artKey = (theme: Theme) => `welcome:${theme}`;
const WIDTH = 344;
const HEIGHT = 92;

function entries(level: Level): Array<{ theme: Theme; x: number }> {
  if (level.kind !== 'race') return [];
  const regions = [...level.regions].sort((a, b) => a.x - b.x);
  return regions.flatMap((region, i) => {
    const isFinale = level.id === 'finale' ||
      (level.id === 'track' && region.world === 'stall' && regions[i - 1]?.world === 'comic');
    const theme = isFinale ? 'finale' : region.world;
    if (!Object.hasOwn(THEMES, theme) || (i > 0 && regions[i - 1]!.world === region.world)) return [];
    return [{ theme: theme as Theme, x: i === 0 ? Math.max(region.x, level.spawn.x) : region.x + 96 }];
  });
}

export function preloadWelcomeSigns(scene: Phaser.Scene, level: Level): void {
  for (const theme of new Set(entries(level).map((entry) => entry.theme))) {
    const key = artKey(theme);
    if (!scene.textures.exists(key)) scene.load.image(key, `/art/ui/welcome_${theme}.png`);
  }
}

/** Scenery that passes behind the track and stays clear of the race HUD. */
export class WelcomeSigns {
  private readonly signs: Array<{ x: number; plaque: Phaser.GameObjects.Container }>;

  constructor(scene: Phaser.Scene, level: Level) {
    const locations = entries(level);
    this.signs = [];
    if (!locations.length) return;
    const layer = screenLayer(scene, -6);
    for (const { x, theme } of locations) {
      const { name, frame, paper, ink } = THEMES[theme];
      const key = artKey(theme);
      const plaque = scene.add.container(0, 142).setVisible(false);
      if (scene.textures.exists(key)) {
        plaque.add(scene.add.image(0, 0, key).setDisplaySize(WIDTH, HEIGHT));
      } else {
        const panel = scene.add.graphics();
        panel.fillStyle(paper).fillRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 12);
        panel.lineStyle(5, frame).strokeRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 12);
        plaque.add(panel);
      }
      const prefix = scene.add.text(0, -10, 'Welcome to', textStyle(18, { color: ink, fontStyle: '500' })).setOrigin(0.5);
      const title = scene.add.text(0, 15, name, textStyle(30, { color: ink, fontStyle: '600' })).setOrigin(0.5);
      plaque.add([prefix, title]);
      layer.add(plaque);
      this.signs.push({ x, plaque });
    }
  }

  update(cameraX: number): void {
    for (const { x, plaque } of this.signs) {
      const screenX = VIEW.width / 2 + (x - cameraX) * 0.72;
      const visible = screenX > -WIDTH / 2 && screenX < VIEW.width + WIDTH / 2;
      plaque.setVisible(visible);
      if (visible) plaque.setX(screenX);
    }
  }
}
