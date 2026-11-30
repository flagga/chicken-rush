/**
 * Writes the authored levels to levels/*.json (validated by the shared schema).
 *
 *   node scripts/levels/build.ts           → levels/{track,buero,stall,aquarium,weltall,freistadt,comic,finale,training}.json
 *   node scripts/levels/build.ts --check   → fail if the JSON files are out of date
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseLevel } from '../../packages/protocol/src/index.ts';
import { stallLevel } from './stall.ts';
import { trainingLevel } from './training.ts';
import { aquariumLevel, bueroLevel, comicLevel, finaleLevel, freistadtLevel, trackLevel, weltallLevel } from './track.ts';

const out = new URL('../../levels/', import.meta.url);
const check = process.argv.includes('--check');
let stale = 0;
for (const level of [trackLevel(), bueroLevel(), stallLevel(), aquariumLevel(), weltallLevel(), freistadtLevel(), comicLevel(), finaleLevel(), trainingLevel()]) {
  parseLevel(level);
  const file = new URL(`${level.id}.json`, out);
  const json = JSON.stringify({ $schema: '../packages/protocol/schema/level.schema.json', ...level }, null, 2) + '\n';
  if (check) {
    let current = '';
    try {
      current = readFileSync(file, 'utf8');
    } catch {
      /* missing counts as stale */
    }
    if (current !== json) {
      console.error(`levels/${level.id}.json is out of date: run npm run levels:build`);
      stale++;
    }
  } else {
    writeFileSync(file, json);
    console.log(`levels/${level.id}.json`);
  }
}
if (stale) process.exit(1);
