import { parseGameConfig, parseLevel } from '@chicken-rush/protocol';
import rawConfig from '@chicken-rush/protocol/data/game-config.json';
import rawTestTrack from '../../../../levels/test-track.json';
import rawStall from '../../../../levels/stall.json';
import rawBuero from '../../../../levels/buero.json';
import rawTrack from '../../../../levels/track.json';
import rawAquarium from '../../../../levels/aquarium.json';
import { compileLevel } from '@chicken-rush/game-core';

// Validated at load so a broken data file fails loudly in the browser too, not just in CI.
export const gameConfig = parseGameConfig(rawConfig);
export const testTrack = compileLevel(parseLevel(rawTestTrack));

export const stallLevel = compileLevel(parseLevel(rawStall));
export const bueroLevel = compileLevel(parseLevel(rawBuero));
export const trackLevel = compileLevel(parseLevel(rawTrack));
export const aquariumLevel = compileLevel(parseLevel(rawAquarium));

export const levels = new Map([trackLevel, bueroLevel, stallLevel, aquariumLevel, testTrack].map((l) => [l.level.id, l]));
