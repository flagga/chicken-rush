/**
 * Stall finale (GAME_DESIGN §8): through the comic portal back into the stall. A last round of the stall's obstacles
 * — tines, planks over a tine bed up to the hayloft, the egg conveyor against the running direction, the floor saw and
 * a feed trough across the pit — then the long home straight with the crowd and the finish gate.
 * 140 tiles ≈ 4 500 px, starting after a 3-tile gap behind the comic city.
 */
import type { LevelBuilder } from './builder.ts';
import { ROWS } from './stall.ts';

const F = 32;
export const FINALE_TILES = 140;

export function buildFinale(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('stall', x(0), FINALE_TILES, F);

  // A — landing back in the stall: hay, a crate stack and the tines.
  b.floor(x(3), 27, F)
    .deco('stall_deco_hay_pile', x(5), F)
    .deco('stall_deco_egg_nest', x(9), F)
    .object('stall_haybale', x(12), F)
    .object('stall_crate', x(16), F)
    .object('stall_haybale', x(16), F - 2)
    .spikes(x(21), F, 3)
    .deco('stall_deco_barn_door', x(25), F)
    .checkpoint(x(27), F - 14, F, F);

  // B — planks over a tine bed up to the hayloft.
  b.floor(x(30), 15, F)
    .spikes(x(33), F, 9)
    .plank(x(33), F - 2, 4)
    .plank(x(39), F - 4, 4)
    .deco('stall_deco_lantern', x(40), F - 4, { hang: true, dy: 10 })
    .floor(x(45), 12, F - 6)
    .deco('stall_deco_chicken_ladder', x(43), F, { layer: 'back' })
    .deco('stall_deco_hay_pile', x(47), F - 6)
    .object('stall_feedsack', x(52), F - 6)
    .deco('stall_deco_cobweb', x(45), F - 6, { hang: true, layer: 'front' });

  // C — down onto the egg conveyor running against you, hay bales on the belt, then the floor saw.
  b.floor(x(57), 4, F)
    .ground(x(61), F, 16, ROWS - F, { kind: 'conveyor', speed: -90 })
    .object('stall_haybale', x(66), F)
    .object('stall_haybale', x(72), F)
    .floor(x(77), 9, F)
    .saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.4 })
    .checkpoint(x(84), F - 14, F, F);

  // D — the last feed trough across the pit.
  b.moving(x(87), F - 1, { path: [{ x: 0, y: 0 }, { x: 6, y: 0 }], period: 3.4 })
    .deco('stall_deco_lantern', x(92), F - 1, { hang: true, dy: 10 });

  // E — the home straight: crowd, finish gate, a bit of run-out behind it.
  b.floor(x(97), FINALE_TILES - 97, F)
    .deco('stall_deco_egg_nest', x(100), F)
    .deco('stall_deco_hay_pile', x(105), F)
    .deco('finish_crowd', x(114), F)
    .finish(x(128), F)
    .deco('stall_deco_barn_door', x(134), F, { flipX: true });

  b.path([
    [x(3), F],
    [x(30), F],
    [x(33), F - 2],
    [x(39), F - 4],
    [x(45), F - 6],
    [x(57), F - 6],
    [x(58), F],
    [x(86), F],
    [x(97), F],
    [x(FINALE_TILES), F],
  ]);
  return x(FINALE_TILES);
}
