/**
 * Superhelden-Comicstadt (GAME_DESIGN §8): rooftops of skyscrapers at normal gravity — hop the gaps between buildings
 * (falling between them costs a checkpoint), up a high-rise on its fire escape, across on a window-cleaner gondola,
 * a swinging wrecking ball, laser roofs and throwing stars, and the comic portal at the end that leads back to the
 * stall. 220 tiles ≈ 7 000 px, starting after a 3-tile gap behind Freistadt and ending on the floor row.
 */
import type { LevelBuilder } from './builder.ts';
import { soundWord, statue, watertank } from './scenery.ts';

const F = 32;
export const COMIC_TILES = 220;

export function buildComic(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('comic', x(0), COMIC_TILES, F);

  // A — the first roof: the super-chicken statue in its searchlight, an AC unit and the billboard (antenna fixed to
  // its side) to hop over.
  b.floor(x(3), 27, F)
    .object('comic_ac_unit', x(14), F)
    .object('comic_billboard', x(19), F)
    .deco('comic_deco_antenna', x(25), F - 2, { dx: -10 });
  statue(b, x(7), F);

  // B — rooftop hopping: gaps of 3 tiles between buildings of different heights, aerial spikes on two roofs.
  b.floor(x(33), 8, F - 2)
    .checkpoint(x(34), F - 18, F - 2, F - 2)
    .floor(x(43), 8, F - 4)
    .spikes(x(47), F - 4, 1)
    .floor(x(54), 8, F - 1)
    .floor(x(65), 6, F - 3)
    .spikes(x(67), F - 3, 1)
    .floor(x(74), 10, F)
    .deco('comic_deco_comic_cloud', x(56), F - 10);

  // C — the wrecking ball swings over a long roof (BAM!); a water tank with its antenna; then up the high-rise on its
  // fire escape.
  b.wreckingBall(x(80), F - 13, 12, 45, 3.2)
    .floor(x(84), 10, F)
    .checkpoint(x(84), F - 18, F, F)
    .object('comic_ac_unit', x(87), F)
    .plank(x(95), F - 3, 3)
    .plank(x(99), F - 6, 3)
    .floor(x(103), 8, F - 8)
    .checkpoint(x(104), F - 26, F - 8, F - 8)
    .deco('comic_deco_comic_cloud', x(100), F - 14);
  watertank(b, x(89), F);
  soundWord(b, 'bam', x(74), F, 7);

  // D — from the high-rise down onto a gondola that carries across the street, then the laser roof with a throwing
  // star (POW!).
  b.moving(x(112), F - 6, { path: [{ x: 0, y: 0 }, { x: 8, y: 5 }], period: 4.4 })
    .floor(x(124), 26, F)
    .checkpoint(x(125), F - 18, F, F)
    .laser(x(131), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.4 })
    .object('comic_ac_unit', x(135), F)
    .saw(x(141), F - 1, { path: [{ x: 0, y: 0 }, { x: 5, y: 0 }], period: 2.2 })
    .laser(x(147), F - 4, 4, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 2.4, phase: 1.2 });
  soundWord(b, 'pow', x(141), F, 6);

  // E — second wrecking ball over a gap (BAM!), two gondolas, a billboard roof.
  b.wreckingBall(x(156), F - 14, 9, 40, 3.6, 1.1)
    .floor(x(153), 3, F)
    .moving(x(157), F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -4 }], period: 3.6 })
    .floor(x(163), 12, F - 2)
    .object('comic_billboard', x(168), F - 2)
    .moving(x(177), F - 2, { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], period: 2.6 });
  soundWord(b, 'bam', x(150), F, 8);

  // Shortcut: a trampoline on the billboard roof flings you onto two cornices over the gondola gap; a laser gate rises and
  // sinks between them.
  b.trampoline(x(164), F - 2, 10)
    .plank(x(171), F - 10, 6)
    .laser(x(178.5), F - 15, 3, { path: [{ x: 0, y: 0 }, { x: 0, y: 3 }], period: 2.2 })
    .plank(x(180), F - 10, 5);

  // F — the last roof: an AC unit and a water tank, the searchlight pointing ahead at the comic portal (back to the
  // stall).
  b.floor(x(186), 34, F)
    .object('comic_ac_unit', x(190), F)
    .deco('comic_deco_searchlight', x(206), F)
    .deco('comic_deco_comic_cloud', x(212), F - 10);
  watertank(b, x(192), F);

  b.path([
    [x(3), F],
    [x(33), F - 2],
    [x(43), F - 4],
    [x(54), F - 1],
    [x(65), F - 3],
    [x(74), F],
    [x(95), F - 3],
    [x(99), F - 6],
    [x(103), F - 8],
    [x(111), F - 8],
    [x(124), F],
    [x(150), F],
    [x(163), F - 2],
    [x(186), F],
    [x(COMIC_TILES), F],
  ]);
  return x(COMIC_TILES);
}
