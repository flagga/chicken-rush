import { reactive } from 'vue';
import { api, type EventInfo, type Me } from './api';
import { sfx } from './audio';

/** Player + event state shared by all pages; polls the event so new quiz rounds show up without reload. */
export const session = reactive({
  me: null as Me | null,
  event: null as EventInfo | null,
  newRound: null as number | null,
  loaded: false,
});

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
    new Notification('Chicken Rush', { body: `Quizrunde ${index} ist freigeschaltet!` });
  }
  sfx('round_start');
}
