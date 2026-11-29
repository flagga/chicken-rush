import { parseGameConfig, parseLevel } from '@chicken-rush/protocol';
import rawConfig from '@chicken-rush/protocol/data/game-config.json';
import rawTestTrack from '../../../../levels/test-track.json';
import { compileLevel } from '@chicken-rush/game-core';

// Validated at load so a broken data file fails loudly in the browser too, not just in CI.
export const gameConfig = parseGameConfig(rawConfig);
export const testTrack = compileLevel(parseLevel(rawTestTrack));

export const levels = new Map([[testTrack.level.id, testTrack]]);
