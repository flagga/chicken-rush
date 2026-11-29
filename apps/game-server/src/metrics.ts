/** Rolling server metrics for the health endpoint and load tests (ARCHITECTURE §11). */
export class Metrics {
  private tickDurations: number[] = [];
  private readonly window = 600; // ~10 s at 60 Hz
  ticks = 0;
  catchUpTicks = 0;
  droppedInputs = 0;
  rejectedMessages = 0;
  snapshotsSent = 0;
  activeRooms = 0;
  connectedClients = 0;

  recordTick(ms: number): void {
    this.ticks++;
    this.tickDurations.push(ms);
    if (this.tickDurations.length > this.window) this.tickDurations.shift();
  }

  snapshot() {
    const sorted = [...this.tickDurations].sort((a, b) => a - b);
    const pct = (p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]! : 0);
    const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return {
      tickMs: { avg: round(avg), p95: round(pct(0.95)), max: round(sorted.at(-1) ?? 0), budget: round(1000 / 60) },
      ticks: this.ticks,
      catchUpTicks: this.catchUpTicks,
      droppedInputs: this.droppedInputs,
      rejectedMessages: this.rejectedMessages,
      snapshotsSent: this.snapshotsSent,
      activeRooms: this.activeRooms,
      connectedClients: this.connectedClients,
      memoryMb: Math.round(process.memoryUsage().rss / 1e6),
    };
  }
}
