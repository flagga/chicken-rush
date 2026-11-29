import { reactive } from 'vue';
import { api, ApiError, type EventInfo, type Me } from './api';

/** Player + event state shared by all pages; polls the event so new quiz rounds show up without reload. */
export const session = reactive({
  me: null as Me | null,
  event: null as EventInfo | null,
  newRound: null as number | null,
  loaded: false,
});

let poller: ReturnType<typeof setInterval> | undefined;
const SOUND_KEY = 'chicken-rush:sound';

export async function refreshEvent(): Promise<void> {
  const before = new Set(session.event?.rounds.filter((r) => r.open).map((r) => r.index) ?? []);
  session.event = await api<EventInfo>('/event');
  const opened = session.event.rounds.filter((r) => r.open && !before.has(r.index));
  if (session.loaded) {
    for (const r of opened) announceRound(r.index);
  }
}

export async function refreshMe(): Promise<Me | null> {
  try {
    session.me = (await api<{ player: Me }>('/me')).player;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) session.me = null;
    else throw e;
  }
  return session.me;
}

export async function loadSession(): Promise<void> {
  await Promise.all([refreshEvent(), refreshMe()]);
  session.loaded = true;
  if (!poller) poller = setInterval(() => void refreshEvent().catch(() => {}), 30_000);
}

/** Browser notification if allowed, otherwise (and additionally) the in-app banner; optional cluck. */
function announceRound(index: number): void {
  session.newRound = index;
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Chicken Rush', { body: `Quizrunde ${index} ist freigeschaltet!` });
  }
  if (soundEnabled()) cluck();
}

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSound(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    // ignore: preference simply is not remembered
  }
  if (on) cluck();
}

/** Two short synthetic "bok-bok" blips (no audio asset needed; only after a user gesture). */
function cluck(): void {
  try {
    const ctx = new AudioContext();
    [0, 0.18].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(700, ctx.currentTime + t);
      osc.frequency.exponentialRampToValueAtTime(350, ctx.currentTime + t + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.15);
    });
  } catch {
    // audio not available
  }
}
