/**
 * Aquarium section (GAME_DESIGN §8): underwater the whole way — gravity 60 %, falling at half speed, so a normal jump
 * reaches ≈ 5 tiles high and 8–9 tiles far and the chickens drift down slowly. Rock steps, sea urchins on the sand,
 * rising air bubbles as lifts over a deep trench, a patrolling pufferfish, and the bubble column at the end that leads
 * up into space. 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind the stall and ending on the floor row.
 */
import type { LevelBuilder } from './builder.ts';
import { bubbles, divingHelmet, reef, starfishOn } from './scenery.ts';

const F = 32;
export const AQUARIUM_TILES = 220;
export const UNDERWATER = { gravityScale: 0.6, fallSpeedScale: 0.5 };

export function buildAquarium(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('aquarium', x(0), AQUARIUM_TILES, F).zone(x(0), AQUARIUM_TILES, UNDERWATER.gravityScale, UNDERWATER.fallSpeedScale);

  // A — the drop into the tank: a reef patch, the treasure chest leaking air, a school of fish up in the open
  // water, two giant shells with a starfish on top.
  b.floor(x(3), 29, F)
    .object('aquarium_chest', x(11), F)
    .object('aquarium_shell', x(19), F)
    .object('aquarium_shell', x(19), F - 2);
  reef(b, x(4), F, { starfish: true });
  bubbles(b, x(11), F - 2, 96);
  starfishOn(b, x(19), F - 4, 64);
  b.deco('aquarium_deco_fish_school', x(14), F - 7);
  reef(b, x(26), F, { flipX: true });

  // B — rock steps 3 tiles apart over sea urchins; the old diving helmet on top of the high rock.
  b.floor(x(32), 20, F)
    .checkpoint(x(33), F - 16, F, F)
    .ground(x(37), F - 3, 4, 3)
    .spikes(x(41), F, 3)
    .ground(x(44), F - 6, 4, 6)
    .spikes(x(48), F, 2);
  starfishOn(b, x(37), F - 3, 128);
  divingHelmet(b, x(45), F - 6, 2);

  // C — deep trench: air bubbles rise and sink, ride them across; fish swim over the trench, a reef on the far side.
  b.moving(x(54), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -5 }], period: 3.2 })
    .moving(x(61), F - 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -6 }], period: 3.2, phase: 1.6 })
    .moving(x(68), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -6 }], period: 3.2 })
    .deco('aquarium_deco_fish_school', x(59), F - 9)
    .plank(x(74), F - 6, 4)
    .floor(x(80), 40, F);
  reef(b, x(82), F, { starfish: true });

  // D — a pufferfish patrols the open water between two rocks (starfish on one, coral at the other's foot); long
  // floating jumps over the urchin beds.
  // Shortcut: a trampoline throws you (floating) onto the high coral shelves over rocks, pufferfish and urchins; a
  // second pufferfish rises and sinks in the gap up there.
  b.trampoline(x(83), F, 9)
    .plank(x(89), F - 8, 7)
    .saw(x(98), F - 12, { path: [{ x: 0, y: 0 }, { x: 0, y: 4 }], period: 2.4 })
    .plank(x(100), F - 9, 5)
    .plank(x(108), F - 8, 6);
  b.object('aquarium_rock', x(88), F)
    .saw(x(96), F - 3, { path: [{ x: 0, y: 0 }, { x: 8, y: 0 }], period: 3.6 })
    .object('aquarium_rock', x(106), F)
    .spikes(x(111), F, 4)
    .deco('aquarium_deco_fish_school', x(98), F - 8)
    .checkpoint(x(118), F - 16, F, F);
  starfishOn(b, x(88), F - 3, 128);
  b.deco('aquarium_deco_coral', x(105), F, { flipX: true, dx: -20 });

  // E — reef: urchin field with islands, a sinking-and-rising pufferfish guards the middle island; then an urchin bed
  // crossed on rising air bubbles. Above it all a ledge 6 tiles up (only with extra jump or the rocket tail) leads
  // along coral shelves straight over islands, pufferfish and bubbles.
  b.ground(x(121), F - 6, 3, 2)
    .plank(x(127), F - 7, 4)
    .plank(x(134), F - 8, 4)
    .plank(x(141), F - 9, 4)
    .plank(x(149), F - 10, 4)
    .plank(x(157), F - 10, 4);
  starfishOn(b, x(121), F - 6, 96);
  b.floor(x(120), 8, F)
    .floor(x(128), 6, F + 1)
    .spikes(x(128), F + 1, 6)
    .floor(x(134), 6, F - 2)
    .saw(x(137), F - 6, { path: [{ x: 0, y: 0 }, { x: 0, y: 3 }], period: 2.4 })
    .floor(x(140), 6, F + 1)
    .spikes(x(140), F + 1, 6)
    .floor(x(146), 4, F)
    .floor(x(150), 14, F + 1)
    .spikes(x(150), F + 1, 14)
    .moving(x(151), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -5 }], period: 3 })
    .moving(x(157), F - 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -5 }], period: 3, phase: 1.5 })
    .floor(x(164), 8, F)
    .object('aquarium_chest', x(168), F)
    .checkpoint(x(163), F - 16, F, F);
  reef(b, x(146), F);
  bubbles(b, x(168), F - 2, 96, 2);
  b.deco('aquarium_deco_fish_school', x(154), F - 9);

  // F — coral climb up to the diving helmet whose bubble column leads up into space.
  b.plank(x(172), F - 3, 4)
    .plank(x(179), F - 6, 4)
    .plank(x(186), F - 9, 4)
    .floor(x(192), 14, F - 6)
    .floor(x(206), 14, F)
    .deco('aquarium_deco_fish_school', x(176), F - 11);
  reef(b, x(193), F - 6);
  divingHelmet(b, x(200), F - 6, 4);
  reef(b, x(211), F, { flipX: true, starfish: true });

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
