import { reactive } from 'vue';

/**
 * Which story/stall pictures have been drawn (apps/web/public/art/story-art.json, written by `npm run assets:build`).
 * Until a picture exists, the pages show a placeholder instead of requesting a missing file.
 */
export const storyArt = reactive({ files: new Set<string>(), loaded: false });

export const artReady: Promise<void> = fetch('/art/story-art.json')
  .then((r) => (r.ok ? r.json() : []))
  .catch(() => [])
  .then((list: string[]) => {
    storyArt.files = new Set(list);
    storyArt.loaded = true;
  });

/** `has('ui/oma_talk')` → true once that PNG is delivered. */
export const hasArt = (name: string) => storyArt.files.has(name);
