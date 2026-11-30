import { reactive } from 'vue';
import { hasSeen, markSeen, session } from '../session';
import { OMA_LINES, type OmaPose } from './oma';

/** What Oma Gertrude is saying right now; one bubble at a time (OmaLayer in App.vue shows it). */
export const oma = reactive({
  current: null as { text: string; pose: OmaPose; key?: string } | null,
  queue: [] as Array<{ text: string; pose: OmaPose; key?: string }>,
});

const fill = (text: string) => text.replaceAll('{name}', session.me?.chicken.chickenName ?? session.me?.name ?? 'Küken');

/** Her line for a place, only the first time (remembered on the server). */
export function sayOnce(id: keyof typeof OMA_LINES): void {
  const key = `oma:${id}`;
  const line = OMA_LINES[id];
  if (!line || hasSeen(key) || oma.current?.key === key || oma.queue.some((q) => q.key === key)) return;
  enqueue({ text: fill(line.text), pose: line.pose, key });
}

/** A line that may come again (hints in the stall, clicking on her). */
export function say(text: string, pose: OmaPose = 'talk'): void {
  if (oma.current?.text === text) return;
  enqueue({ text: fill(text), pose });
}

function enqueue(line: { text: string; pose: OmaPose; key?: string }): void {
  if (!oma.current) oma.current = line;
  else oma.queue.push(line);
}

/** The bubble was closed: remember it and show the next one. */
export function next(): void {
  if (oma.current?.key) markSeen(oma.current.key);
  oma.current = oma.queue.shift() ?? null;
}

/** Leaving a place drops what she wanted to say there (lines not shown stay unseen). */
export function hush(): void {
  oma.queue = [];
  if (oma.current && !oma.current.key) oma.current = null;
}
