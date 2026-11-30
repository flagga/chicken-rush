import { parseGameConfig, parseLevel } from '@chicken-rush/protocol';
import rawConfig from '@chicken-rush/protocol/data/game-config.json';
import rawTestTrack from '../../../../levels/test-track.json';
import rawStall from '../../../../levels/stall.json';
import rawBuero from '../../../../levels/buero.json';
import rawTrack from '../../../../levels/track.json';
import rawAquarium from '../../../../levels/aquarium.json';
import rawWeltall from '../../../../levels/weltall.json';
import rawFreistadt from '../../../../levels/freistadt.json';
import rawComic from '../../../../levels/comic.json';
import rawFinale from '../../../../levels/finale.json';
import rawTraining from '../../../../levels/training.json';
import { compileLevel } from '@chicken-rush/game-core';

// Validated at load so a broken data file fails loudly in the browser too, not just in CI.
export const gameConfig = parseGameConfig(rawConfig);
export const testTrack = compileLevel(parseLevel(rawTestTrack));

export const stallLevel = compileLevel(parseLevel(rawStall));
export const bueroLevel = compileLevel(parseLevel(rawBuero));
export const trackLevel = compileLevel(parseLevel(rawTrack));
export const aquariumLevel = compileLevel(parseLevel(rawAquarium));
export const weltallLevel = compileLevel(parseLevel(rawWeltall));
export const freistadtLevel = compileLevel(parseLevel(rawFreistadt));
export const comicLevel = compileLevel(parseLevel(rawComic));
export const finaleLevel = compileLevel(parseLevel(rawFinale));
export const trainingLevel = compileLevel(parseLevel(rawTraining));

export const levels = new Map([trackLevel, bueroLevel, stallLevel, aquariumLevel, weltallLevel, freistadtLevel, comicLevel, finaleLevel, trainingLevel, testTrack].map((l) => [l.level.id, l]));
