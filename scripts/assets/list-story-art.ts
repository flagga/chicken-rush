/**
 * Lists the story and stall art that has been delivered (docs/UX_PLAN.md §7) into apps/web/public/art/story-art.json.
 * The pages use a drawn picture when it is listed and a placeholder otherwise, without probing missing files.
 *
 *   node scripts/assets/list-story-art.ts
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';

const art = new URL('../../apps/web/public/art/', import.meta.url);
const files: string[] = [];
for (const dir of ['story', 'hub', 'ui', 'fx']) {
  const url = new URL(`${dir}/`, art);
  if (!existsSync(url)) continue;
  for (const f of readdirSync(url).sort()) if (f.endsWith('.png')) files.push(`${dir}/${f.replace(/\.png$/, '')}`);
}
writeFileSync(new URL('story-art.json', art), `${JSON.stringify(files, null, 1)}\n`);
console.log(`story art: ${files.length} files listed → apps/web/public/art/story-art.json`);
