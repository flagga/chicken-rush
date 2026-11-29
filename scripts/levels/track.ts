/**
 * The race track: all sections chained left to right on one floor row (GAME_DESIGN §8 order). Sections that are not
 * authored yet are simply missing; each section returns where the next one starts.
 */
import { LevelBuilder } from './builder.ts';
import { BUERO_TILES, buildBuero } from './buero.ts';
import { ROWS, STALL_TILES, buildStall } from './stall.ts';

const F = 32;

export function trackLevel() {
  const width = BUERO_TILES + STALL_TILES;
  const b = new LevelBuilder({ id: 'track', name: 'Chicken Rush', kind: 'race', widthTiles: width, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  let x = buildBuero(b, 0);
  x = buildStall(b, x);
  b.finish(x - 8, F).deco('finish_crowd', x - 20, F);
  return b.build();
}

/** Office prologue on its own, for testing. */
export function bueroLevel() {
  const b = new LevelBuilder({ id: 'buero', name: 'Büro-Prolog', kind: 'race', widthTiles: BUERO_TILES + 12, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  const x = buildBuero(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}
