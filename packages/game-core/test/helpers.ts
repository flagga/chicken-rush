import { readFileSync } from 'node:fs';
import { parseGameConfig, parseLevel, type LevelInput } from '@chicken-rush/protocol';
import { compileLevel, computeEffectiveStats, type Loadout, type SimContext } from '../src/index.ts';

const root = new URL('../../../', import.meta.url);
export const config = parseGameConfig(JSON.parse(readFileSync(new URL('packages/protocol/data/game-config.json', root), 'utf8')));
export const testTrack = compileLevel(parseLevel(JSON.parse(readFileSync(new URL('levels/test-track.json', root), 'utf8'))));

/** A long flat floor for isolated physics measurements; spawn at x=100 on y=1000. */
export function flatLevel(extra: Partial<LevelInput> = {}) {
  return compileLevel(
    parseLevel({
      id: 'flat',
      version: 1,
      name: 'flat',
      kind: 'training',
      bounds: { width: 20000, height: 2000 },
      spawn: { x: 100, y: 1000 },
      solids: [{ x: 0, y: 1000, w: 20000, h: 200 }],
      checkpoints: [],
      finish: { x: 19900, y: 900, w: 50, h: 100 },
      progressPath: [{ x: 0, y: 982 }, { x: 20000, y: 982 }],
      ...extra,
    }),
  );
}

export function ctxFor(loadout: Partial<Loadout> = {}, level = flatLevel()): SimContext {
  return { config, level, stats: computeEffectiveStats(config, { training: {}, equipped: [], ...loadout }) };
}
