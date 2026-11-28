import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseGameConfig, type GameConfig } from '@chicken-rush/protocol';

export interface LoadedConfig {
  config: GameConfig;
  /** sha256 of the raw file bytes; Laravel computes the same hash so both sides can verify they run one config. */
  hash: string;
}

const DEFAULT_PATH = new URL('../../../packages/protocol/data/game-config.json', import.meta.url);

export function loadGameConfig(path: string | URL = process.env.GAME_CONFIG_PATH ?? DEFAULT_PATH): LoadedConfig {
  const raw = readFileSync(path);
  return {
    config: parseGameConfig(JSON.parse(raw.toString('utf8'))),
    hash: createHash('sha256').update(raw).digest('hex'),
  };
}
