/**
 * Trainingsplatz (GAME_DESIGN §6): a short stall yard with every mechanic of the race once, signposted, and room for
 * the three dummy chickens the TrainingScene puts at TRAINING_DUMMIES. Not a race section: no time pressure, wide
 * landings, a checkpoint after each station.
 */
import { LevelBuilder } from './builder.ts';
import { barnDoor, hay, ladder, lantern, nest, nestOn } from './scenery.ts';
import { ROWS } from './stall.ts';

const F = 32;
export const TRAINING_TILES = 112;
/** Tile x of the dummy chickens (standing on the floor row). */
export const TRAINING_DUMMIES = [22, 38, 77];

export function trainingLevel() {
  const b = new LevelBuilder({ id: 'training', name: 'Trainingsplatz', kind: 'training', widthTiles: TRAINING_TILES, heightTiles: ROWS, spawn: { tx: 4, floor: F } });
  b.region('stall', 0, TRAINING_TILES, F);

  // Start, a hay bale to jump on, first dummy for the wing flap (F) and items.
  b.floor(0, 25, F).object('stall_haybale', 12, F).label('Leertaste = springen (halten = höher)', 5, F - 7).label('Dummy: F = Flügel, 1–5 = Items', 17, F - 4);
  barnDoor(b, 1, F);
  nestOn(b, 12, F - 2);

  // A pit to jump over, the second dummy behind it.
  b.floor(28, 16, F).checkpoint(28, F - 14, F, F).label('Abgrund: mit Anlauf', 24, F - 6);
  hay(b, 41, F);

  // Conveyor against the running direction with a hay bale on it; perches above it for jump builds (high route).
  b.ground(44, F, 14, ROWS - F, { kind: 'conveyor', speed: -80 })
    .object('stall_haybale', 50, F)
    .label('Förderband: dagegen anlaufen', 49, F - 6)
    .plank(45, F - 4, 4)
    .plank(51, F - 4, 4)
    .label('Hohe Route: braucht Sprungkraft', 45, F - 8);
  ladder(b, 46, F, F - 4);
  lantern(b, 53, F - 4);

  // Ice: slippery, braking takes long (suction shoes grip).
  b.ground(58, F, 8, ROWS - F, { kind: 'ice' }).label('Eis: rutschig', 59, F - 3);

  // Third dummy, a saw to time, then a lift across the last pit.
  b.floor(66, 18, F)
    .checkpoint(67, F - 14, F, F)
    .saw(72, F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.4 })
    .label('Säge: Timing abwarten', 69, F - 6)
    .moving(85, F - 1, { path: [{ x: 0, y: 0 }, { x: 4, y: 0 }], period: 3 })
    .label('Plattform: mitfahren', 84, F - 5);
  nest(b, 80, F);

  // Last stretch to the finish.
  b.floor(93, TRAINING_TILES - 93, F).checkpoint(94, F - 14, F, F).finish(104, F).spikes(99, F, 2).label('Stacheln', 98, F - 3);
  hay(b, 107, F);

  b.path([[4, F], [44, F], [66, F], [93, F], [TRAINING_TILES, F]]);
  return b.build();
}
