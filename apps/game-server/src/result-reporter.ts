import type { Standing } from '@chicken-rush/game-core';

/**
 * Delivers final results of managed races to Laravel. Results stay in memory and are retried until Laravel
 * confirms; Laravel ingests idempotently, so a retry after a lost response is harmless.
 */
export class ResultReporter {
  private readonly pending = new Map<string, Standing[]>();
  private timer: ReturnType<typeof setInterval> | undefined;

  private readonly baseUrl: string;
  private readonly secret: string;
  private readonly retryMs: number;

  // Plain fields: Node runs this file with type stripping, which does not support parameter properties.
  constructor(baseUrl: string, secret: string, retryMs = 5000) {
    this.baseUrl = baseUrl;
    this.secret = secret;
    this.retryMs = retryMs;
  }

  report(raceId: string, standings: Standing[]): void {
    this.pending.set(raceId, standings);
    void this.flush();
    this.timer ??= setInterval(() => void this.flush(), this.retryMs);
  }

  pendingRaces(): string[] {
    return [...this.pending.keys()];
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private async flush(): Promise<void> {
    for (const [raceId, standings] of this.pending) {
      try {
        const res = await fetch(`${this.baseUrl}/races/${raceId}/results`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${this.secret}` },
          body: JSON.stringify({ standings }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) this.pending.delete(raceId);
        else console.warn(JSON.stringify({ msg: 'result delivery rejected', raceId, status: res.status }));
      } catch (e) {
        console.warn(JSON.stringify({ msg: 'result delivery failed, will retry', raceId, error: String(e) }));
      }
    }
    if (this.pending.size === 0) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }
}
