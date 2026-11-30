/**
 * Hühnerstall section (GAME_DESIGN §8): hay bales and wooden planks, a hayloft climb, the first fork (slow egg
 * conveyor below, plank route above for jump builds), feed troughs over a pit and the water channel that leads on
 * to the aquarium. ~224 tiles ≈ 7 200 px. Standard chicken: steps ≤ 2 tiles, gaps ≤ 3–4 tiles (jump ≈ 3 up, 4–5 wide).
 */
import { LevelBuilder } from './builder.ts';
import { barnDoor, cobweb, hay, ladder, lantern, nest, nestOn } from './scenery.ts';

/** Walkable floor row of the stall; the level is 36 rows high, so only 4 rows of ground show below the floor. */
const F = 32;
export const ROWS = F + 4;
export const STALL_TILES = 224;

export function buildStall(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('stall', x(0), STALL_TILES, F);

  // A — entrance: the barn door, a hay corner (bale, crate stack with a nest on top) and the pitchfork tines.
  b.floor(x(0), 30, F);
  barnDoor(b, x(3), F);
  b.object('stall_haybale', x(12), F)
    .object('stall_crate', x(17), F)
    .object('stall_haybale', x(17), F - 2)
    .object('stall_crate', x(19), F)
    .spikes(x(24), F, 2);
  hay(b, x(14), F);
  nestOn(b, x(17), F - 4);
  nest(b, x(27), F);

  // B — the hayloft: perches up from the checkpoint, a ladder leaning against the high one, the loft with its feed
  // sack, hay and a cobweb in the corner under its edge.
  b.floor(x(33), 29, F)
    .checkpoint(x(34), F - 14, F, F)
    .plank(x(39), F - 2, 4)
    .plank(x(44), F - 4, 4)
    .floor(x(50), 12, F - 6)
    .object('stall_feedsack', x(58), F - 6);
  ladder(b, x(45), F, F - 4);
  lantern(b, x(46.5), F - 4);
  hay(b, x(56), F - 6, { flipX: true });
  nest(b, x(52), F - 6);
  cobweb(b, x(48), F - 4, { flipX: true });

  // C — down from the loft; a saw guards the floor, then tines.
  b.floor(x(62), 14, F)
    .saw(x(68), F - 2, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.4 })
    .spikes(x(72), F, 2);
  hay(b, x(62), F);

  // D — fork, the egg tunnel. Below: the egg conveyor runs against you under a low hayloft ceiling, so you cannot hop
  // along it. Above: the ceiling is the fast way, joined by perches on both ends and past the saw; reachable only with
  // extra jump (training/boots) or the rocket tail, a ladder shows the way up.
  b.floor(x(76), 4, F)
    .checkpoint(x(76), F - 14, F, F)
    .ground(x(80), F, 20, ROWS - F, { kind: 'conveyor', speed: -120 })
    .ground(x(81), F - 4, 18, 2)
    .floor(x(100), 14, F)
    .saw(x(107), F - 1, { path: [{ x: 0, y: 0 }, { x: 3, y: 0 }], period: 3.4, phase: 0.6 })
    .plank(x(77), F - 4, 4)
    .plank(x(99), F - 4, 10)
    .checkpoint(x(113), F - 14, F, F);
  ladder(b, x(78), F, F - 4);
  cobweb(b, x(81), F - 2);
  hay(b, x(88), F - 4);
  nest(b, x(94), F - 4);
  lantern(b, x(104), F - 4);
  nest(b, x(110), F);

  // E — feed troughs swing across a wide pit, with a hay-stack pillar to rest on; then the feed store behind the
  // second barn door: crate with a nest, feed sack, hay.
  b.floor(x(114), 18, F)
    .moving(x(132), F - 1, { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], period: 3 })
    .floor(x(144), 2, F - 1)
    .object('stall_haybale', x(144), F - 1)
    .moving(x(147), F - 1, { path: [{ x: 0, y: 0 }, { x: 8, y: 0 }], period: 4, phase: 1.8 })
    .floor(x(160), 26, F)
    .checkpoint(x(162), F - 14, F, F)
    .object('stall_crate', x(176), F)
    .object('stall_feedsack', x(180), F);
  // Shortcut: a trampoline throws you onto the rafters over the pit (no waiting for the troughs); a saw drops through the
  // gap between the first two rafters.
  b.trampoline(x(127), F, 9)
    .plank(x(132), F - 8, 6)
    .saw(x(139.5), F - 10, { path: [{ x: 0, y: 0 }, { x: 0, y: 3 }], period: 1.8 })
    .plank(x(141), F - 9, 5)
    .plank(x(149), F - 8, 9);
  nest(b, x(117), F);
  hay(b, x(124), F, { flipX: true });
  barnDoor(b, x(168), F, { flipX: true });
  nestOn(b, x(176), F - 2);
  hay(b, x(182), F);

  // F — the water channel (later the way into the aquarium): hop across on planks; nests on the far side.
  b.water(x(186), F + 1, 12, 1)
    .ground(x(186), F + 2, 12, 2)
    .plank(x(188), F - 1, 3)
    .plank(x(193), F - 1, 3)
    .floor(x(198), 26, F);
  nest(b, x(203), F);
  nest(b, x(214), F, { flipX: true });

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
