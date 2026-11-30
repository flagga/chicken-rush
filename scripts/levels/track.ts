/**
 * The race track: all sections chained left to right on one floor row (GAME_DESIGN §8 order); each section returns
 * where the next one starts, and the stall finale holds the finish.
 */
import { LevelBuilder } from './builder.ts';
import { BUERO_TILES, buildBuero } from './buero.ts';
import { ROWS, STALL_TILES, buildStall } from './stall.ts';
import { AQUARIUM_TILES, buildAquarium } from './aquarium.ts';
import { WELTALL_TILES, buildWeltall } from './weltall.ts';
import { FREISTADT_TILES, buildFreistadt } from './freistadt.ts';
import { COMIC_TILES, buildComic } from './comic.ts';
import { FINALE_TILES, buildFinale } from './finale.ts';

const F = 32;

export function trackLevel() {
  const width = BUERO_TILES + STALL_TILES + AQUARIUM_TILES + WELTALL_TILES + FREISTADT_TILES + COMIC_TILES + FINALE_TILES;
  const b = new LevelBuilder({ id: 'track', name: 'Chicken Rush', kind: 'race', widthTiles: width, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  let x = buildBuero(b, 0);
  x = buildStall(b, x);
  x = buildAquarium(b, x);
  x = buildWeltall(b, x);
  x = buildFreistadt(b, x);
  x = buildComic(b, x);
  buildFinale(b, x);
  return b.build();
}

/** Office prologue on its own, for testing. */
export function bueroLevel() {
  const b = new LevelBuilder({ id: 'buero', name: 'Büro-Prolog', kind: 'race', widthTiles: BUERO_TILES + 12, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  const x = buildBuero(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}

/** Aquarium on its own (with a short sandy run-up), for testing. */
export function aquariumLevel() {
  const b = new LevelBuilder({ id: 'aquarium', name: 'Aquarium', kind: 'race', widthTiles: AQUARIUM_TILES + 12, heightTiles: ROWS, spawn: { tx: 6, floor: F } });
  const x = buildAquarium(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}

/** Space on its own (with a short run-up), for testing. */
export function weltallLevel() {
  const b = new LevelBuilder({ id: 'weltall', name: 'Weltall', kind: 'race', widthTiles: WELTALL_TILES + 12, heightTiles: ROWS, spawn: { tx: 6, floor: F } });
  const x = buildWeltall(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}

/** Freistadt on its own (with a short run-up), for testing. */
export function freistadtLevel() {
  const b = new LevelBuilder({ id: 'freistadt', name: 'Freistadt', kind: 'race', widthTiles: FREISTADT_TILES + 12, heightTiles: ROWS, spawn: { tx: 6, floor: F } });
  const x = buildFreistadt(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}

/** Comic city on its own (with a short run-up), for testing. */
export function comicLevel() {
  const b = new LevelBuilder({ id: 'comic', name: 'Superhelden-Stadt', kind: 'race', widthTiles: COMIC_TILES + 12, heightTiles: ROWS, spawn: { tx: 6, floor: F } });
  const x = buildComic(b, 0);
  b.floor(x, 12, F).finish(x + 6, F).path([[x + 12, F]]);
  return b.build();
}

/** Stall finale on its own, for testing. */
export function finaleLevel() {
  const b = new LevelBuilder({ id: 'finale', name: 'Stall-Finale', kind: 'race', widthTiles: FINALE_TILES, heightTiles: ROWS, spawn: { tx: 6, floor: F } });
  buildFinale(b, 0);
  return b.build();
}
