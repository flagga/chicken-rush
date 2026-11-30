import { computed } from 'vue';
import { session } from '../session';
import type { PlaceId } from './places';

/**
 * "What's next?" (docs/UX_PLAN.md §4, Der Stall): exactly one place glows in the stall and in the place bar, and Oma
 * points at it. Derived from the event phase and the player's progress only.
 */
export interface NextStep {
  place: PlaceId;
  line: string;
}

export const nextStep = computed<NextStep | null>(() => {
  const me = session.me;
  const ev = session.event;
  if (!me || !ev) return null;
  if (ev.state === 'published') return { place: 'crown', line: 'Komm, wir krönen das Goldene Huhn!' };
  if (ev.state === 'racing') return { place: 'start', line: 'Lauf, Huhn, lauf! Der große Lauf hat begonnen.' };
  if (ev.state === 'lobby' && !me.ready) return { place: 'start', line: 'Es geht los! Alle Hühner an die Startlinie!' };
  if (!me.questionnaireSubmitted) return { place: 'book', line: 'Erst ins Stallbuch eintragen, dann wird getratscht!' };
  if (session.newRound) return { place: 'gossip', line: 'Psst! Es wird wieder getratscht.' };
  return null;
});

/** Places that are closed right now, with the reason shown on hover. */
export const closedPlaces = computed<Partial<Record<PlaceId, string>>>(() => {
  const me = session.me;
  const ev = session.event;
  const closed: Partial<Record<PlaceId, string>> = {};
  if (!me || !ev) return closed;
  if (me.ready && ev.state === 'lobby') {
    for (const p of ['shop', 'gym', 'mirror', 'gossip'] as const) closed[p] = 'Du stehst an der Startlinie.';
  }
  if (ev.state !== 'lobby' && ev.state !== 'racing') closed.start = ev.racePlannedAt ? 'Öffnet kurz vor dem großen Lauf.' : 'Öffnet kurz vor dem großen Lauf.';
  if (ev.state !== 'published') closed.crown = closed.chronicle = 'Nach dem großen Lauf.';
  return closed;
});
