/**
 * Weltall section (GAME_DESIGN §8): low gravity the whole way — gravity 50 %, fall speed 55 %, so a normal jump reaches
 * ≈ 6 tiles high and ≈ 10 tiles far. Moon surface with craters, a field of drifting asteroids, slippery ice comets,
 * laser barriers that rise and sink, and a giant crater: everyone can cross on a slow asteroid, the fan tail glides
 * straight over. Ends on the floor row where the landing on the Freistadt roofs follows.
 * 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind the aquarium.
 */
import type { LevelBuilder } from './builder.ts';

const F = 32;
export const WELTALL_TILES = 220;
export const LOW_GRAVITY = { gravityScale: 0.5, fallSpeedScale: 0.55 };

export function buildWeltall(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('weltall', x(0), WELTALL_TILES, F).zone(x(0), WELTALL_TILES, LOW_GRAVITY.gravityScale, LOW_GRAVITY.fallSpeedScale);

  // A — moon surface: learn the big jumps over two craters, moon rocks and the chicken flag.
  b.floor(x(3), 17, F)
    .deco('weltall_deco_chicken_flag', x(6), F)
    .object('weltall_moonrock', x(12), F)
    .deco('weltall_deco_ringed_planet', x(14), F - 13)
    .floor(x(26), 14, F)
    .object('weltall_crate', x(31), F)
    .deco('weltall_deco_satellite_dish', x(36), F)
    .checkpoint(x(38), F - 18, F, F);

  // B — asteroid field: drifting asteroids and two floating rock islands over the void.
  b.moving(x(42), F - 2, { path: [{ x: 0, y: 0 }, { x: 4, y: -2 }], period: 4 })
    .ground(x(50), F - 5, 4, 2)
    .moving(x(56), F - 4, { path: [{ x: 0, y: 0 }, { x: 0, y: 4 }], period: 3.4 })
    .ground(x(63), F - 3, 4, 2)
    .deco('weltall_deco_comet', x(58), F - 14)
    .moving(x(69), F - 2, { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], period: 3.6, phase: 1 });

  // C — ice comets: slippery floating islands, a laser barrier to hop over on the last one.
  b.floor(x(80), 10, F)
    .ground(x(93), F - 3, 8, 2, { kind: 'ice' })
    .ground(x(104), F - 5, 8, 2, { kind: 'ice' })
    .ground(x(115), F - 2, 10, 2, { kind: 'ice' })
    .laser(x(120), F - 5, 3)
    .floor(x(128), 6, F)
    .checkpoint(x(129), F - 18, F, F);

  // D — space station deck: laser barriers rise and sink, run under or jump over; satellites as cover.
  b.floor(x(134), 34, F)
    .deco('weltall_deco_space_station', x(136), F - 10)
    .laser(x(142), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.6 })
    .object('weltall_satellite', x(147), F)
    .laser(x(154), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.6, phase: 1.3 })
    .object('weltall_crate', x(158), F)
    .laser(x(163), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.2 })
    .deco('weltall_deco_star_cluster', x(150), F - 15)
    .checkpoint(x(166), F - 18, F, F);

  // E — the giant crater (20 tiles): a slow asteroid ferries everyone across; with the fan tail you glide over it.
  b.moving(x(170), F - 1, { path: [{ x: 0, y: 0 }, { x: 15, y: -1 }], period: 7 })
    .deco('weltall_deco_comet', x(178), F - 12, { flipX: true })
    .floor(x(190), 30, F)
    .object('weltall_moonrock', x(196), F)
    .deco('weltall_deco_chicken_flag', x(204), F)
    .deco('weltall_deco_ringed_planet', x(208), F - 14);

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
