/**
 * Stall finale (GAME_DESIGN §8): through the comic portal back into the stall. A last round of the stall's obstacles
 * — tines, planks over a tine bed up to the hayloft, the egg conveyor against the running direction, the floor saw and
 * a feed trough across the pit — then the home straight through the coronation barn into the Golden Nest.
 * 140 tiles ≈ 4 500 px, starting after a 3-tile gap behind the comic city.
 */
import type { LevelBuilder } from './builder.ts';
import { cobweb, barnDoor, hay, ladder, lantern, nest, nestOn } from './scenery.ts';
import { ROWS } from './stall.ts';

const F = 32;
export const FINALE_TILES = 140;

export function buildFinale(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('stall', x(0), FINALE_TILES, F);

  // A — landing back in the stall: a hay corner (bale, crate stack with a nest on top) and the tines.
  b.floor(x(3), 27, F)
    .object('stall_haybale', x(12), F)
    .object('stall_crate', x(16), F)
    .object('stall_haybale', x(16), F - 2)
    .spikes(x(22), F, 2)
    .checkpoint(x(24), F - 14, F, F);
  nest(b, x(5), F);
  hay(b, x(14), F);
  nestOn(b, x(16), F - 4);

  // B — perches over a tine bed up to the hayloft: a ladder against the high perch, a lantern under it, a cobweb in
  // the corner, the loft with hay, a nest and the feed sack.
  b.floor(x(30), 15, F)
    .spikes(x(33), F, 9)
    .plank(x(33), F - 2, 4)
    .plank(x(39), F - 4, 4)
    // The daring way: drop from the first perch onto the trampoline in the middle of the tine bed, it throws you
    // straight up into the hayloft. Miss it and you land in the tines.
    .trampoline(x(37), F, 8)
    .floor(x(45), 12, F - 6)
    .object('stall_feedsack', x(52), F - 6);
  ladder(b, x(40), F, F - 4);
  lantern(b, x(41.5), F - 4);
  cobweb(b, x(43), F - 4, { flipX: true });
  nest(b, x(46), F - 6);
  hay(b, x(54), F - 6, { flipX: true });

  // C — down onto the egg conveyor running against you, hay bales on the belt, then the floor saw.
  b.floor(x(57), 4, F)
    .ground(x(61), F, 16, ROWS - F, { kind: 'conveyor', speed: -90 })
    .object('stall_haybale', x(66), F)
    .object('stall_haybale', x(72), F)
    .floor(x(77), 9, F)
    .saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.4 });
  hay(b, x(57), F);

  // D — the last feed trough across the pit.
  b.moving(x(87), F - 1, { path: [{ x: 0, y: 0 }, { x: 6, y: 0 }], period: 3.4 });

  // E — the home straight (STORY.md): through the barn door into the coronation barn — string lights under the roof,
  // hay-bale stands with the cheering crowd — up to the Golden Nest with the Golden Chicken statue. The finish is a
  // jump into the nest; a bit of run-out behind it.
  b.floor(x(97), FINALE_TILES - 97, F)
    .deco('stall_deco_hay_stand', x(104), F)
    .deco('finish_crowd', x(110), F)
    // The dive: a trampoline right in front of the nest throws you in a high arc straight into the Golden Nest.
    .trampoline(x(121), F, 7)
    .deco('stall_deco_string_lights', x(103), F - 9, { hang: true })
    .deco('stall_deco_string_lights', x(111), F - 9, { hang: true, flipX: true })
    .deco('stall_deco_string_lights', x(119), F - 9, { hang: true })
    .goldenNest(x(127), F);
  barnDoor(b, x(100), F);
  nest(b, x(137), F, { flipX: true });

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
