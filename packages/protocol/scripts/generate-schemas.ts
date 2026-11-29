/**
 * Generates JSON Schema files from the zod schemas so Laravel (PHP) can validate the same data.
 * `--check` fails if the committed schema files are out of date (used in CI).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AnimationSetSchema, EquipmentVisualsSchema, GameConfigSchema, LevelSchema, RigSchema } from '../src/index.ts';

const outDir = fileURLToPath(new URL('../schema/', import.meta.url));
const assetDir = fileURLToPath(new URL('../../../assets/chicken/schema/', import.meta.url));
const targets = [
  { file: outDir + 'game-config.schema.json', schema: GameConfigSchema, title: 'Chicken Rush game config' },
  { file: outDir + 'level.schema.json', schema: LevelSchema, title: 'Chicken Rush level' },
  // Editors (VS Code etc.) validate the asset JSON files against these while you edit them.
  { file: assetDir + 'rig.schema.json', schema: RigSchema, title: 'Chicken Rush chicken rig' },
  { file: assetDir + 'animations.schema.json', schema: AnimationSetSchema, title: 'Chicken Rush chicken animations' },
  { file: assetDir + 'equipment.schema.json', schema: EquipmentVisualsSchema, title: 'Chicken Rush equipment visuals' },
];

const check = process.argv.includes('--check');
let stale = false;
for (const { file, schema, title } of targets) {
  const json = { title, ...z.toJSONSchema(schema, { io: 'input', target: 'draft-2020-12' }) };
  const content = `${JSON.stringify(json, null, 2)}\n`;
  const path = file;
  if (check) {
    let current = '';
    try {
      current = readFileSync(path, 'utf8');
    } catch {
      // missing file counts as stale
    }
    if (current !== content) {
      console.error(`stale: ${file} (run npm run gen:schema)`);
      stale = true;
    }
  } else {
    writeFileSync(path, content);
    console.log(`wrote ${file}`);
  }
}
if (stale) process.exit(1);
