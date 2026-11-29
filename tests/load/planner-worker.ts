/** Route planning off the main thread so the bot network loop stays responsive. */
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { compileLevel, computeEffectiveStats, searchRoute, type PlayerState, type SimContext } from '@chicken-rush/game-core';
import { parseGameConfig, parseLevel } from '@chicken-rush/protocol';

const root = new URL('../../', import.meta.url);
const config = parseGameConfig(JSON.parse(readFileSync(new URL('packages/protocol/data/game-config.json', root), 'utf8')));
const level = compileLevel(parseLevel(JSON.parse(readFileSync(new URL(`levels/${(workerData as { level: string }).level}.json`, root), 'utf8'))));
const ctx: SimContext = { config, level, stats: computeEffectiveStats(config, { training: {}, equipped: [] }) };

parentPort!.on('message', (msg: { id: number; state: PlayerState; tick: number }) => {
  const r = searchRoute(ctx, { beamWidth: 24, maxTicks: 900, from: { state: msg.state, tick: msg.tick } });
  // Bitmask per tick keeps the message small: left 1, right 2, jump 4, sprint 8.
  const bits = r.inputs.map((i) => (i.left ? 1 : 0) | (i.right ? 2 : 0) | (i.jump ? 4 : 0) | (i.sprint ? 8 : 0));
  parentPort!.postMessage({ id: msg.id, from: msg.tick, bits });
});
