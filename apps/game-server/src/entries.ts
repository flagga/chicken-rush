import type { PlayerEntry } from '@chicken-rush/game-core';
import type { AppearanceData } from '@chicken-rush/protocol';

export type RaceEntry = PlayerEntry & { appearance?: AppearanceData };

/**
 * Where a race gets each participant's locked build from. M2: an in-memory registry filled by the dev ticket
 * endpoint. M6: Laravel's committed race snapshot via the internal API.
 */
export interface EntryProvider {
  get(raceId: string, playerId: string): RaceEntry | undefined;
  /** All participants of a managed race (fixed at the admin start); empty for open dev races. */
  list(raceId: string): RaceEntry[];
}

export class InMemoryEntries implements EntryProvider {
  private readonly entries = new Map<string, RaceEntry>();
  private readonly managed = new Map<string, RaceEntry[]>();

  set(raceId: string, entry: RaceEntry): void {
    this.entries.set(`${raceId}/${entry.id}`, entry);
  }

  setManaged(raceId: string, entries: RaceEntry[]): void {
    this.managed.set(raceId, entries);
    for (const e of entries) this.set(raceId, e);
  }

  get(raceId: string, playerId: string): RaceEntry | undefined {
    return this.entries.get(`${raceId}/${playerId}`);
  }

  list(raceId: string): RaceEntry[] {
    return this.managed.get(raceId) ?? [];
  }

  /** Stale tickets of a finished race must not open a fresh room with the same race id. */
  deleteRace(raceId: string): void {
    for (const key of this.entries.keys()) if (key.startsWith(`${raceId}/`)) this.entries.delete(key);
    this.managed.delete(raceId);
  }
}
