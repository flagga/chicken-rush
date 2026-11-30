import { reactive } from 'vue';
import { api, type CoopChicken, type EventInfo, type Me } from './api';
import { sfx } from './audio';

/** Player + event state shared by all pages; polls the event so new quiz rounds show up without reload. */
export const session = reactive({
  me: null as Me | null,
  event: null as EventInfo | null,
  newRound: null as number | null,
  loaded: false,
  /** All hatched chickens (the stall, pecking order, start line); loaded on demand. */
  coop: [] as CoopChicken[],
});

export async function refreshCoop(): Promise<CoopChicken[]> {
  session.coop = (await api<{ players: CoopChicken[] }>('/coop')).players;
  return session.coop;
}

/** Story moment or Oma line `key` was shown: remembered on the server, so it does not come back on another device. */
export function hasSeen(key: string): boolean {
  return session.me?.seen.includes(key) ?? true;
}

export function markSeen(key: string): void {
  if (!session.me || session.me.seen.includes(key)) return;
  session.me.seen.push(key);
  void api('/me/seen', { method: 'POST', body: { key } }).catch(() => {});
}

let poller: ReturnType<typeof setInterval> | undefined;

export async function refreshEvent(): Promise<void> {
  const before = new Set(session.event?.rounds.filter((r) => r.open).map((r) => r.index) ?? []);
  session.event = await api<EventInfo>('/event');
  const opened = session.event.rounds.filter((r) => r.open && !before.has(r.index));
  if (session.loaded) {
    for (const r of opened) announceRound(r.index);
  }
}

export async function refreshMe(): Promise<Me | null> {
  session.me = (await api<{ player: Me | null }>('/session')).player;
  return session.me;
}

export async function loadSession(): Promise<void> {
  await Promise.all([refreshEvent(), refreshMe()]);
  session.loaded = true;
  // Every 8 s: new quiz rounds and fun races (sign-up, start) reach everyone quickly.
  if (!poller) poller = setInterval(() => void refreshEvent().catch(() => {}), 8_000);
}

/** Browser notification if allowed, otherwise (and additionally) the in-app banner; a cluck if sound is on. */
function announceRound(index: number): void {
  session.newRound = index;
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Chicken Rush', { body: `Psst! Gackerrunde ${index} – es wird wieder getratscht.` });
  }
  sfx('round_start');
}
