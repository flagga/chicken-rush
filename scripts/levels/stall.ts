/**
 * Hühnerstall section (GAME_DESIGN §8): hay bales and wooden planks, a hayloft climb, the first fork (slow egg
 * conveyor below, plank route above for jump builds), feed troughs over a pit and the water channel that leads on
 * to the aquarium. ~224 tiles ≈ 7 200 px. Standard chicken: steps ≤ 2 tiles, gaps ≤ 3–4 tiles (jump ≈ 3 up, 4–5 wide).
 */
import { LevelBuilder } from './builder.ts';

/** Walkable floor row of the stall; the level is 36 rows high, so only 4 rows of ground show below the floor. */
const F = 32;
export const ROWS = F + 4;
export const STALL_TILES = 224;

export function buildStall(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('stall', x(0), STALL_TILES, F);

  // A — intro: barn door, first hay bales, a crate step and the pitchfork tines.
  b.floor(x(0), 30, F)
    .deco('stall_deco_barn_door', x(1), F)
    .deco('stall_deco_egg_nest', x(9), F)
    .object('stall_haybale', x(12), F)
    .object('stall_crate', x(17), F)
    .object('stall_haybale', x(17), F - 2)
    .object('stall_crate', x(19), F)
    .spikes(x(23), F, 3)
    .deco('stall_deco_hay_pile', x(27), F);

  // B — small pit, checkpoint, planks up to the hayloft and down again.
  b.floor(x(33), 29, F)
    .checkpoint(x(34), F - 14, F, F)
    .plank(x(39), F - 2, 4)
    .deco('stall_deco_lantern', x(41), F - 2, { hang: true, dy: 10 })
    .plank(x(44), F - 4, 4)
    .floor(x(50), 12, F - 6)
    .deco('stall_deco_hay_pile', x(52), F - 6)
    .deco('stall_deco_chicken_ladder', x(47), F, { layer: 'back' })
    .deco('stall_deco_cobweb', x(50), F - 6, { hang: true, layer: 'front' })
    .object('stall_feedsack', x(58), F - 6)
    .deco('stall_deco_lantern', x(46), F - 4, { hang: true, dy: 10 });

  // C — down from the loft; a saw guards the floor, then tines.
  b.floor(x(62), 14, F)
    .saw(x(68), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.4 })
    .spikes(x(72), F, 2)
    .deco('stall_deco_egg_nest', x(74), F);

  // D — fork. Below: egg conveyor against the running direction with hay bales on it. Above: planks 4 tiles up,
  // reachable only with extra jump (training/boots) or the rocket tail; skips the conveyor and the second saw.
  b.floor(x(76), 4, F)
    .ground(x(80), F, 20, ROWS - F, { kind: 'conveyor', speed: -90 })
    .object('stall_haybale', x(87), F)
    .object('stall_haybale', x(94), F)
    .floor(x(100), 14, F)
    .saw(x(106), F - 1, { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], period: 2.8, phase: 0.6 })
    .plank(x(77), F - 4, 4)
    .plank(x(84), F - 4, 4)
    .plank(x(91), F - 4, 4)
    .plank(x(98), F - 4, 4)
    .plank(x(105), F - 4, 4)
    .deco('stall_deco_lantern', x(92), F - 4, { hang: true, dy: 10 })
    .checkpoint(x(113), F - 14, F, F);

  // E — feed troughs swing across a wide pit, with a hay-stack pillar to rest on.
  b.floor(x(114), 18, F)
    .moving(x(133), F - 1, { path: [{ x: 0, y: 0 }, { x: 7, y: 0 }], period: 3.6 })
    .floor(x(144), 2, F - 1)
    .object('stall_haybale', x(144), F - 1)
    .moving(x(147), F - 1, { path: [{ x: 0, y: 0 }, { x: 8, y: 0 }], period: 4, phase: 1.8 })
    .floor(x(160), 26, F)
    .checkpoint(x(162), F - 14, F, F)
    .deco('stall_deco_barn_door', x(168), F, { flipX: true })
    .object('stall_crate', x(176), F)
    .object('stall_feedsack', x(180), F)
    .deco('stall_deco_hay_pile', x(183), F);

  // F — the water channel (later the way into the aquarium): hop across on planks.
  b.water(x(186), F + 1, 12, 1)
    .ground(x(186), F + 2, 12, 2)
    .plank(x(188), F - 1, 3)
    .plank(x(193), F - 1, 3)
    .floor(x(198), 26, F)
    .deco('stall_deco_egg_nest', x(203), F)
    .deco('stall_deco_lantern', x(194), F - 1, { hang: true, dy: 10 })
    .deco('stall_deco_cobweb', x(186), F - 1, { hang: true, layer: 'front', flipX: true, dx: -40 });

  b.path([
    [x(3), F],
    [x(30), F],
    [x(33), F],
    [x(39), F - 2],
    [x(44), F - 4],
    [x(50), F - 6],
    [x(62), F - 6],
    [x(63), F],
    [x(132), F],
    [x(160), F],
    [x(186), F],
    [x(198), F],
    [x(STALL_TILES), F],
  ]);
  return x(STALL_TILES);
}

/** Standalone stall level for testing the section on its own. */
export function stallLevel() {
  const b = new LevelBuilder({ id: 'stall', name: 'Hühnerstall', kind: 'race', widthTiles: STALL_TILES, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  buildStall(b);
  b.finish(216, F);
  return b.build();
}
