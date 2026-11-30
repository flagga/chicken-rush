/**
 * Weltall section (GAME_DESIGN §8): low gravity the whole way — gravity 50 %, fall speed 55 %, so a normal jump reaches
 * ≈ 6 tiles high and ≈ 10 tiles far. Moon surface with craters, a field of drifting asteroids, slippery ice comets,
 * laser barriers that rise and sink, and a giant crater: everyone can cross on a slow asteroid, the fan tail glides
 * straight over. Ends on the floor row where the landing on the Freistadt roofs follows.
 * 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind the aquarium.
 */
import type { LevelBuilder } from './builder.ts';
import { dishOnCrate, sky } from './scenery.ts';

const F = 32;
export const WELTALL_TILES = 220;
export const LOW_GRAVITY = { gravityScale: 0.5, fallSpeedScale: 0.55 };

export function buildWeltall(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('weltall', x(0), WELTALL_TILES, F).zone(x(0), WELTALL_TILES, LOW_GRAVITY.gravityScale, LOW_GRAVITY.fallSpeedScale);

  // A — moon surface: the chicken flag where the chickens land, a moon rock, the first crater, then a supply depot
  // (crate with a satellite dish) at the checkpoint. Sky pieces stay high above the course, one per screen.
  b.floor(x(3), 17, F)
    .deco('weltall_deco_chicken_flag', x(4), F)
    .object('weltall_moonrock', x(12), F)
    .floor(x(26), 14, F)
    .checkpoint(x(34), F - 18, F, F);
  dishOnCrate(b, x(31), F);
  sky(b, 'weltall_deco_ringed_planet', x(14), F, 9);

  // B — asteroid field: drifting asteroids and two floating rock islands over the void; a comet streaks past.
  b.moving(x(42), F - 2, { path: [{ x: 0, y: 0 }, { x: 4, y: -2 }], period: 4 })
    .ground(x(50), F - 5, 4, 2)
    .moving(x(56), F - 4, { path: [{ x: 0, y: 0 }, { x: 0, y: 4 }], period: 3.4 })
    .ground(x(63), F - 3, 4, 2)
    .moving(x(69), F - 2, { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], period: 3.6, phase: 1 });
  sky(b, 'weltall_deco_comet', x(58), F, 10);

  // C — ice comets: a flag on the ledge after the asteroid field, slippery floating islands, a laser barrier to hop
  // over on the last one; a satellite drifts by.
  b.floor(x(80), 10, F)
    .checkpoint(x(81), F - 18, F, F)
    .deco('weltall_deco_chicken_flag', x(81), F)
    .ground(x(93), F - 3, 8, 2, { kind: 'ice' })
    .ground(x(104), F - 5, 11, 2, { kind: 'ice' })
    .laser(x(113), F - 8, 3)
    .ground(x(115), F - 2, 10, 2, { kind: 'ice' })
    .laser(x(120), F - 5, 3)
    .floor(x(128), 6, F)
    .checkpoint(x(128), F - 18, F, F);
  sky(b, 'weltall_deco_space_station', x(104), F, 11);

  // D — space station deck: laser barriers rise and sink, run under or jump over; the station's satellite and a
  // supply crate with its dish as cover.
  b.floor(x(134), 34, F)
    .checkpoint(x(138), F - 18, F, F)
    .laser(x(142), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.6 })
    .object('weltall_satellite', x(147), F)
    .laser(x(154), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.6, phase: 1.3 })
    .laser(x(163), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.2 });
  dishOnCrate(b, x(158), F);
  sky(b, 'weltall_deco_star_cluster', x(150), F, 9);


  // Shortcut over the crater for the brave: a floating rock in the middle of it. Jump from the deck edge onto the rock,
  // then one long low-gravity leap to the far side, no waiting for the slow asteroid. A comet circles high above the
  // rock: time the second leap. Fall short and you float down into the crater.
  b.plank(x(175), F - 2, 5)
    .saw(x(178), F - 12, { path: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 0, y: 2 }, { x: -4, y: 1 }], period: 2.8, mode: 'loop' });

  // E — the giant crater (20 tiles): a slow asteroid ferries everyone across; with the fan tail you glide over it.
  // On the far side a moon rock and the flag of the chickens who made it; the ringed planet rises over the landing.
  b.moving(x(170), F - 1, { path: [{ x: 0, y: 0 }, { x: 15, y: -1 }], period: 7 })
    .moving(x(170), F + 1, { path: [{ x: 0, y: 0 }, { x: 15, y: 0 }], period: 7, phase: 3.5 })
    .floor(x(190), 30, F)
    .deco('weltall_deco_chicken_flag', x(192), F)
    .object('weltall_moonrock', x(196), F);
  sky(b, 'weltall_deco_comet', x(178), F, 8, { flipX: true });
  sky(b, 'weltall_deco_ringed_planet', x(208), F, 9);

  b.path([
    [x(3), F],
    [x(40), F],
    [x(42), F - 2],
    [x(50), F - 5],
    [x(63), F - 3],
    [x(80), F],
    [x(93), F - 3],
    [x(104), F - 5],
    [x(115), F - 2],
    [x(128), F],
    [x(168), F],
    [x(190), F],
    [x(WELTALL_TILES), F],
  ]);
  return x(WELTALL_TILES);
}
