import type { PlayerEntry } from '@chicken-rush/game-core';

/**
 * Where a race gets each participant's locked build from. M2: an in-memory registry filled by the dev ticket
 * endpoint. M6: Laravel's committed race snapshot via the internal API.
 */
export interface EntryProvider {
  get(raceId: string, playerId: string): PlayerEntry | undefined;
}

export class InMemoryEntries implements EntryProvider {
  private readonly entries = new Map<string, PlayerEntry>();

  set(raceId: string, entry: PlayerEntry): void {
    this.entries.set(`${raceId}/${entry.id}`, entry);
  }

  get(raceId: string, playerId: string): PlayerEntry | undefined {
    return this.entries.get(`${raceId}/${playerId}`);
  }

  /** Stale tickets of a finished race must not open a fresh room with the same race id. */
  deleteRace(raceId: string): void {
    for (const key of this.entries.keys()) if (key.startsWith(`${raceId}/`)) this.entries.delete(key);
  }
}
