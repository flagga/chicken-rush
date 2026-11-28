/** Validates the shared game config and every level JSON file against the zod schemas (incl. cross-field rules). */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseGameConfig, parseLevel } from '../src/index.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p: string): unknown => JSON.parse(readFileSync(root + p, 'utf8'));

let failed = false;
const run = (label: string, fn: () => void) => {
  try {
    fn();
    console.log(`ok   ${label}`);
  } catch (e) {
    failed = true;
    console.error(`FAIL ${label}\n${e instanceof Error ? e.message : String(e)}`);
  }
};

run('packages/protocol/data/game-config.json', () => parseGameConfig(read('packages/protocol/data/game-config.json')));
for (const f of readdirSync(root + 'levels').filter((f) => f.endsWith('.json'))) {
  run(`levels/${f}`, () => parseLevel(read(`levels/${f}`)));
}
if (failed) process.exit(1);
