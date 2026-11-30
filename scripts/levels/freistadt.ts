/**
 * Freistadt section (GAME_DESIGN §8): the old town at normal gravity — market street, climbing the town wall, a fork
 * (fast roof beams with wide jumps above, the street with a rolling mill-wheel star below), the Linzertor, crossing
 * the Feldaist in a pulley basket, and up onto the roofs at the end (the roofline that turns into the comic skyline).
 * 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind space and ending on the floor row.
 */
import type { LevelBuilder } from './builder.ts';

const F = 32;
export const FREISTADT_TILES = 220;

export function buildFreistadt(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('freistadt', x(0), FREISTADT_TILES, F);

  // A — market street: inn sign, lanterns, a barrel, the market stall's roof and a barrel stack up to the wall.
  b.floor(x(3), 27, F)
    .deco('freistadt_deco_inn_sign', x(5), F)
    .deco('freistadt_deco_lantern', x(9), F)
    .object('freistadt_barrel', x(13), F)
    .object('freistadt_market_stall', x(18), F)
    .deco('freistadt_deco_flower_box', x(25), F)
    .object('freistadt_barrel', x(27), F)
    .object('freistadt_barrel', x(27), F - 2);

  // B — along the town wall (fence tines on top), then down to the street.
  b.floor(x(30), 12, F - 5)
    .spikes(x(35), F - 5, 2)
    .deco('freistadt_deco_lantern', x(39), F - 5)
    .floor(x(42), 68, F)
    .checkpoint(x(44), F - 16, F, F);

  // C — fork. Above: roof beams 5 tiles apart (fast, sprint helps). Below: the street with a rolling mill-wheel
  // star, a well and fence tines.
  b.object('freistadt_barrel', x(57), F)
    .plank(x(60), F - 4, 4)
    .plank(x(69), F - 6, 4)
    .plank(x(78), F - 6, 4)
    .plank(x(87), F - 6, 4)
    .plank(x(96), F - 5, 4)
    .deco('freistadt_deco_clothesline', x(73), F - 6, { hang: true })
    .object('freistadt_barrel', x(64), F)
    .object('freistadt_well', x(71), F)
    .saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 10, y: 0 }], period: 4.2 })
    .spikes(x(93), F, 3)
    .object('freistadt_barrel', x(102), F)
    .deco('freistadt_deco_flower_box', x(106), F);

  // D — through the Linzertor: market stall and fence tines on the way.
  b.floor(x(110), 40, F)
    .checkpoint(x(112), F - 16, F, F)
    .deco('freistadt_deco_town_tower', x(118), F)
    .object('freistadt_market_stall', x(128), F)
    .deco('freistadt_deco_lantern', x(135), F)
    .spikes(x(139), F, 3)
    .object('freistadt_barrel', x(145), F);

  // E — the Feldaist: ride the pulley basket across, a pier post in the middle to land on.
  b.water(x(150), F + 1, 16, 1)
    .ground(x(150), F + 2, 16, 2)
    .moving(x(151), F - 1, { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], period: 3 })
    .floor(x(158), 2, F)
    .moving(x(161), F - 1, { path: [{ x: 0, y: 0 }, { x: 1, y: 0 }], period: 2.4, phase: 1.2 })
    .floor(x(166), 24, F)
    .checkpoint(x(168), F - 16, F, F)
    .deco('freistadt_deco_church_tower', x(172), F)
    .deco('freistadt_deco_flower_box', x(181), F)
    .object('freistadt_barrel', x(186), F);

  // F — up onto the roofs: barrel steps, along the roof ridge, down to the floor row for the next section.
  b.floor(x(190), 8, F)
    .object('freistadt_barrel', x(196), F)
    .floor(x(198), 16, F - 4)
    .deco('freistadt_deco_clothesline', x(202), F - 4)
    .deco('freistadt_deco_lantern', x(210), F - 4)
    .floor(x(214), 6, F);

  b.path([
    [x(3), F],
    [x(27), F - 4],
    [x(30), F - 5],
    [x(42), F - 5],
    [x(43), F],
    [x(150), F],
    [x(166), F],
    [x(196), F],
    [x(198), F - 4],
    [x(214), F - 4],
    [x(215), F],
    [x(FREISTADT_TILES), F],
  ]);
  return x(FREISTADT_TILES);
}
