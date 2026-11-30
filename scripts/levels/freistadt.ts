/**
 * Freistadt section (GAME_DESIGN §8): the old town at normal gravity — market street, climbing the town wall, a fork
 * (fast roof beams with wide jumps above, the street with a rolling mill-wheel star below), the Linzertor, crossing
 * the Feldaist in a pulley basket, and up onto the roofs at the end (the roofline that turns into the comic skyline).
 * 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind space and ending on the floor row.
 */
import type { LevelBuilder } from './builder.ts';
import { clothesline, innSign, tower, wallLantern, windowBox } from './scenery.ts';

const F = 32;
export const FREISTADT_TILES = 260;

export function buildFreistadt(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('freistadt', x(0), FREISTADT_TILES, F);

  // A — market street: a barrel by the market stall, then the inn built into the town wall (sign, window box and
  // lantern on the wall, beer barrels stacked in front of it — the way up).
  b.floor(x(3), 27, F)
    .object('freistadt_barrel', x(13), F)
    .object('freistadt_market_stall', x(18), F)
    .object('freistadt_barrel', x(27), F)
    .object('freistadt_barrel', x(27), F - 2);

  // B — along the town wall (fence tines on top), then down to the street.
  b.floor(x(30), 12, F - 5)
    .spikes(x(35), F - 5, 2)
    .floor(x(42), 68, F)
    .checkpoint(x(44), F - 16, F, F);
  innSign(b, x(30), F - 1.5, { dx: 6 });
  windowBox(b, x(34), F - 1.5);
  wallLantern(b, x(38.5), F - 1.5);

  // C — fork. Above: roof beams 5 tiles apart (fast) with washing hung between them. Below: the well
  // square with barrels, two rolling mill-wheel stars and fence tines, so the beams are the quicker way.
  b.object('freistadt_barrel', x(57), F)
    .saw(x(62), F - 1, { path: [{ x: 0, y: 0 }, { x: 7, y: 0 }], period: 3.2, phase: 1.6 })
    .plank(x(60), F - 4, 4)
    .plank(x(69), F - 6, 4)
    .plank(x(78), F - 6, 4)
    .plank(x(87), F - 6, 4)
    .plank(x(96), F - 5, 4)
    .object('freistadt_well', x(71), F)
    .saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 10, y: 0 }], period: 4.2 })
    .spikes(x(93), F, 3)
    .object('freistadt_barrel', x(102), F);
  clothesline(b, x(73), x(78), F - 6);
  clothesline(b, x(82), x(87), F - 6);

  // D — through the Linzertor (lanterns either side of the gate), then the frozen market square (ice: a booster with
  // suction shoes) and the second market stall.
  b.floor(x(110), 16, F)
    .ground(x(126), F, 14, 4, { kind: 'ice' })
    .floor(x(140), 10, F)
    .checkpoint(x(112), F - 16, F, F)
    .object('freistadt_market_stall', x(128), F)
    .spikes(x(143), F, 2)
    .object('freistadt_barrel', x(145), F);
  tower(b, 'freistadt_deco_town_tower', x(118), F);

  // D2 — over the rooftops of the old town: the market stall's awning, up onto a house (fence tines on its ridge), down
  // onto a lower roof, up to the inn and back down to the river. Window boxes, lanterns and the inn sign sit on the
  // house fronts.
  b.floor(x(150), 10, F)
    .object('freistadt_market_stall', x(152), F)
    .floor(x(160), 8, F - 5)
    .spikes(x(164), F - 5, 1)
    .floor(x(168), 10, F - 3)
    .floor(x(178), 8, F - 6)
    .floor(x(186), 4, F);
  windowBox(b, x(161), F - 2.5);
  wallLantern(b, x(170.5), F - 1);
  innSign(b, x(179), F - 3, { dx: 6 });
  windowBox(b, x(182), F - 3);
  windowBox(b, x(182), F - 1);
  b.deco('freistadt_deco_clothesline', x(176), F - 6, { hang: true, scale: 0.9 });

  // E — the Feldaist: ride the pulley basket across, a pier post in the middle to land on; the church tower greets
  // you on the far bank.
  // Shortcut: a trampoline on the bank throws you onto the washing-line bridge over the river (no waiting for the basket);
  // a mill-wheel star rolls back and forth on it, jump over it.
  b.trampoline(x(186), F, 9)
    .plank(x(192), F - 8, 12)
    .saw(x(197), F - 9, { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], period: 2.6 });
  clothesline(b, x(192), x(204), F - 12);
  b.water(x(190), F + 1, 16, 1)
    .ground(x(190), F + 2, 16, 2)
    .moving(x(191), F - 1, { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], period: 3 })
    .floor(x(198), 2, F)
    .moving(x(201), F - 1, { path: [{ x: 0, y: 0 }, { x: 1, y: 0 }], period: 2.4, phase: 1.2 })
    .floor(x(206), 24, F)
    .checkpoint(x(208), F - 16, F, F)
    .object('freistadt_barrel', x(226), F);
  tower(b, 'freistadt_deco_church_tower', x(213), F);

  // F — up onto the roofs: a barrel step onto the house (window boxes and a lantern on its front), along the roof
  // ridge, down to the floor row for the next section.
  b.floor(x(230), 8, F)
    .object('freistadt_barrel', x(236), F)
    .floor(x(238), 16, F - 4)
    .floor(x(254), 6, F);
  windowBox(b, x(240), F - 1);
  wallLantern(b, x(245), F - 1.5);
  windowBox(b, x(249), F - 1);

  b.path([
    [x(3), F],
    [x(27), F - 4],
    [x(30), F - 5],
    [x(42), F - 5],
    [x(43), F],
    [x(152), F - 3],
    [x(160), F - 5],
    [x(168), F - 3],
    [x(178), F - 6],
    [x(186), F],
    [x(190), F],
    [x(206), F],
    [x(236), F],
    [x(238), F - 4],
    [x(254), F - 4],
    [x(255), F],
    [x(FREISTADT_TILES), F],
  ]);
  return x(FREISTADT_TILES);
}
