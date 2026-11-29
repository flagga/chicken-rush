/**
 * Aquarium section (GAME_DESIGN §8): underwater the whole way — gravity 60 %, falling at half speed, so a normal jump
 * reaches ≈ 5 tiles high and 8–9 tiles far and the chickens drift down slowly. Rock steps, sea urchins on the sand,
 * rising air bubbles as lifts over a deep trench, a patrolling pufferfish, and the bubble column at the end that leads
 * up into space. 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind the stall and ending on the floor row.
 */
import type { LevelBuilder } from './builder.ts';

const F = 32;
export const AQUARIUM_TILES = 220;
export const UNDERWATER = { gravityScale: 0.6, fallSpeedScale: 0.5 };

export function buildAquarium(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('aquarium', x(0), AQUARIUM_TILES, F).zone(x(0), AQUARIUM_TILES, UNDERWATER.gravityScale, UNDERWATER.fallSpeedScale);

  // A — the drop into the tank: sand, a treasure chest and a giant shell to get used to floating.
  b.floor(x(3), 29, F)
    .deco('aquarium_deco_kelp', x(4), F)
    .deco('aquarium_deco_starfish', x(8), F)
    .object('aquarium_chest', x(11), F)
    .deco('aquarium_deco_fish_school', x(15), F - 7)
    .object('aquarium_shell', x(19), F)
    .object('aquarium_shell', x(19), F - 2)
    .deco('aquarium_deco_coral', x(26), F);

  // B — rock steps 3 tiles apart over sea urchins.
  b.floor(x(32), 20, F)
    .checkpoint(x(33), F - 16, F, F)
    .ground(x(37), F - 3, 4, 3)
    .spikes(x(41), F, 3)
    .ground(x(44), F - 6, 4, 6)
    .spikes(x(48), F, 3)
    .deco('aquarium_deco_kelp', x(49), F, { layer: 'front' })
    .deco('aquarium_deco_diving_helmet', x(45), F - 6);

  // C — deep trench: air bubbles rise and sink, ride them across; coral branches on the far side.
  b.moving(x(54), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -6 }], period: 3.2 })
    .moving(x(61), F - 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -6 }], period: 3.2, phase: 1.6 })
    .moving(x(68), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -6 }], period: 3.2 })
    .deco('aquarium_deco_bubbles', x(58), F - 10)
    .deco('aquarium_deco_bubbles', x(72), F - 6)
    .plank(x(74), F - 6, 4)
    .floor(x(80), 40, F)
    .deco('aquarium_deco_coral', x(81), F);

  // D — a pufferfish patrols the open water between rocks; long floating jumps over the urchin beds.
  b.object('aquarium_rock', x(88), F)
    .saw(x(96), F - 3, { path: [{ x: 0, y: 0 }, { x: 8, y: 0 }], period: 3.6 })
    .object('aquarium_rock', x(106), F)
    .spikes(x(111), F, 4)
    .deco('aquarium_deco_fish_school', x(100), F - 9)
    .deco('aquarium_deco_starfish', x(117), F)
    .checkpoint(x(118), F - 16, F, F);

  // E — reef: urchin field with islands, a sinking-and-rising pufferfish guards the middle island.
  b.floor(x(120), 8, F)
    .floor(x(128), 6, F + 1)
    .spikes(x(128), F + 1, 6)
    .floor(x(134), 6, F - 2)
    .saw(x(137), F - 6, { path: [{ x: 0, y: 0 }, { x: 0, y: 3 }], period: 2.4 })
    .floor(x(140), 6, F + 1)
    .spikes(x(140), F + 1, 6)
    .floor(x(146), 26, F)
    .deco('aquarium_deco_kelp', x(150), F)
    .object('aquarium_chest', x(156), F)
    .deco('aquarium_deco_coral', x(162), F, { flipX: true })
    .checkpoint(x(166), F - 16, F, F);

  // F — coral climb up to the bubble column at the end (the way up into space).
  b.plank(x(172), F - 3, 4)
    .plank(x(179), F - 6, 4)
    .plank(x(186), F - 9, 4)
    .floor(x(192), 14, F - 6)
    .deco('aquarium_deco_bubbles', x(198), F - 6)
    .deco('aquarium_deco_fish_school', x(200), F - 14)
    .floor(x(206), 14, F)
    .deco('aquarium_deco_bubbles', x(212), F, { flipX: true });

  b.path([
    [x(3), F],
    [x(37), F - 3],
    [x(44), F - 6],
    [x(52), F],
    [x(54), F - 4],
    [x(74), F - 6],
    [x(80), F],
    [x(172), F],
    [x(179), F - 6],
    [x(186), F - 9],
    [x(206), F - 6],
    [x(207), F],
    [x(AQUARIUM_TILES), F],
  ]);
  return x(AQUARIUM_TILES);
}
