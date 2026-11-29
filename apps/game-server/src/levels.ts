import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileLevel, type CompiledLevel } from '@chicken-rush/game-core';
import { parseLevel } from '@chicken-rush/protocol';

const DEFAULT_DIR = fileURLToPath(new URL('../../../levels/', import.meta.url));

export function loadLevels(dir: string = process.env.LEVELS_DIR ?? DEFAULT_DIR): Map<string, CompiledLevel> {
  const levels = new Map<string, CompiledLevel>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const level = parseLevel(JSON.parse(readFileSync(join(dir, file), 'utf8')));
    levels.set(level.id, compileLevel(level));
  }
  return levels;
}
