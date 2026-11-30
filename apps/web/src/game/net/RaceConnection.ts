import { Client, type Room } from '@colyseus/sdk';
import {
  clonePlayer,
  computeEffectiveStats,
  encodeInput,
  modifiers,
  NO_RACE_INPUT,
  stepPlayer,
  type CombatState,
  type CompiledLevel,
  type PlayerState,
  type RaceEvent,
  type RaceInput,
  type RacePlayer,
  type ResultsMessage,
  type RosterEntry,
  type SelfMessage,
  type SimContext,
  type SnapshotEntry,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@chicken-rush/game-core';
import { MSG, type GameConfig } from '@chicken-rush/protocol';

/** Remote chickens are drawn this many ticks in the past so there are always two snapshots to blend. */
const INTERPOLATION_TICKS = 6;
const MAX_PENDING_INPUTS = 120;
const MAX_SNAPSHOTS = 40;

export interface RemotePose {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  flags: number;
  checkpoint: number;
}

export interface ConnectionEvents {
  roster?(roster: RosterEntry[]): void;
  phase?(phase: SnapshotMessage['ph']): void;
  results?(results: ResultsMessage): void;
  raceEvents?(events: RaceEvent[]): void;
  closed?(code: number): void;
}

/**
 * Browser side of a race: client-side prediction for the own chicken (same `stepPlayer` as the server),
 * reconciliation on every authoritative `self` message, and snapshot interpolation for everybody else.
 */
export class RaceConnection {
  room!: Room;
  welcome!: WelcomeMessage;
  ctx!: SimContext;
  roster: RosterEntry[] = [];
  results: ResultsMessage | null = null;
  phase: SnapshotMessage['ph'] = 'lobby';
  startTick: number | null = null;
  rankOrder: string[] = [];
  inventory: Record<string, number> = {};
  combat: CombatState | null = null;
  pingMs = 0;
  introSeconds = 0;

  /** Predicted own state and the tick it is valid for (= next tick to simulate). */
  predicted: PlayerState | null = null;
  predictedTick = 0;
  /** Correction from the last reconciliation, decayed visually so jumps are smoothed. */
  renderOffset = { x: 0, y: 0 };
  /**
   * Own position before the last local tick: the scene draws between this and `predicted` by how far the frame is
   * into the next tick, so the chicken moves smoothly at any display rate (60 Hz simulation, 60–120 Hz screens).
   */
  prevPos: { x: number; y: number } | null = null;

  private seq = 0;
  private pending: Array<{ seq: number; input: RaceInput }> = [];
  private snapshots: Array<{ msg: SnapshotMessage; at: number }> = [];
  private pingTimer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly config: GameConfig,
    private readonly levels: ReadonlyMap<string, CompiledLevel>,
    readonly events: ConnectionEvents = {},
  ) {}

  async connect(endpoint: string, raceId: string, ticket: string): Promise<void> {
    this.room = await new Client(endpoint).joinOrCreate('race', { raceId, ticket });
    // The SDK's own session resume is not used: reconnecting means joining again with the ticket.
    this.room.reconnection.enabled = false;
    await new Promise<void>((resolve, reject) => {
      this.room.onMessage(MSG.welcome, (m: WelcomeMessage) => {
        const level = this.levels.get(m.levelId);
        if (!level) return reject(new Error(`unknown level ${m.levelId}`));
        this.welcome = m;
        this.roster = m.roster;
        this.phase = m.phase;
        this.startTick = m.startTick;
        this.ctx = { config: this.config, level, stats: computeEffectiveStats(this.config, m.loadout) };
        this.introSeconds = m.introSeconds;
        resolve();
      });
      this.room.onMessage(MSG.self, (m: SelfMessage) => this.onSelf(m));
      this.room.onMessage(MSG.snapshot, (m: SnapshotMessage) => this.onSnapshot(m));
      this.room.onMessage(MSG.roster, (r: RosterEntry[]) => {
        this.roster = r;
        this.events.roster?.(r);
      });
      this.room.onMessage(MSG.results, (r: ResultsMessage) => {
        this.results = r;
        this.events.results?.(r);
      });
      this.room.onMessage(MSG.pong, (m: { sentAt: number }) => (this.pingMs = Date.now() - m.sentAt));
      this.room.onLeave((code) => {
        clearInterval(this.pingTimer);
        this.events.closed?.(code);
      });
    });
    this.pingTimer = setInterval(() => this.room.send(MSG.ping, Date.now()), 2000);
  }

  /** Own player id, or null when watching only. */
  get you(): string | null {
    return this.welcome.you;
  }

  get spectator(): boolean {
    return this.welcome.you === null;
  }

  startRace(): void {
    this.room.send(MSG.start);
  }

  leave(): void {
    clearInterval(this.pingTimer);
    void this.room?.leave();
  }

  /** One local tick: send the buttons and advance the prediction with exactly the server's rules. */
  tick(input: RaceInput): void {
    if (!this.predicted || this.spectator) return;
    const seq = ++this.seq;
    this.pending.push({ seq, input });
    if (this.pending.length > MAX_PENDING_INPUTS) this.pending.shift();
    this.room.send(MSG.input, encodeInput(seq, input));
    this.prevPos = { x: this.predicted.x, y: this.predicted.y };
    this.predictStep(input);
  }

  private predictStep(input: RaceInput): void {
    const p = this.predicted!;
    if (p.status === 'finished') return;
    const active = this.startTick !== null && this.predictedTick >= this.startTick;
    const mods = this.combat ? modifiers({ combat: this.combat, ctx: this.ctx } as RacePlayer) : undefined;
    stepPlayer(p, active ? input : NO_RACE_INPUT, this.ctx, this.predictedTick, mods);
    this.predictedTick++;
  }

  private onSelf(m: SelfMessage): void {
    this.inventory = m.inv;
    this.combat = m.c;
    const before = this.predicted ? { x: this.predicted.x, y: this.predicted.y } : null;
    this.predicted = clonePlayer(m.s);
    this.predictedTick = m.t;
    this.pending = this.pending.filter((p) => p.seq > m.ack);
    for (const { input } of this.pending) this.predictStep(input);
    if (before) {
      const dx = before.x - this.predicted.x;
      const dy = before.y - this.predicted.y;
      // Small corrections are blended out; big ones (respawn, knockback) snap. The previous position moves along with
      // the correction, so the in-between drawing stays continuous.
      if (Math.hypot(dx, dy) < 80) {
        this.renderOffset.x += dx;
        this.renderOffset.y += dy;
        if (this.prevPos) this.prevPos = { x: this.prevPos.x - dx, y: this.prevPos.y - dy };
      } else {
        this.renderOffset = { x: 0, y: 0 };
        this.prevPos = null;
      }
    }
  }

  private onSnapshot(m: SnapshotMessage): void {
    if (m.ph !== this.phase) this.events.phase?.(m.ph);
    this.phase = m.ph;
    this.startTick = m.st;
    this.rankOrder = m.rk;
    this.snapshots.push({ msg: m, at: performance.now() });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
    if (m.ev?.length) this.events.raceEvents?.(m.ev);
  }

  /** Estimated current server tick, from the newest snapshot plus local time since it arrived. */
  serverTickNow(): number {
    const last = this.snapshots.at(-1);
    if (!last) return 0;
    return last.msg.t + ((performance.now() - last.at) * this.config.physics.tickRate) / 1000;
  }

  /** Other chickens, interpolated between the two snapshots around (now - interpolation delay). */
  remotePoses(): RemotePose[] {
    const target = this.serverTickNow() - INTERPOLATION_TICKS;
    let a = this.snapshots[0];
    let b = this.snapshots.at(-1);
    for (let i = this.snapshots.length - 1; i > 0; i--) {
      if (this.snapshots[i - 1]!.msg.t <= target) {
        a = this.snapshots[i - 1];
        b = this.snapshots[i];
        break;
      }
    }
    if (!a || !b) return [];
    const span = b.msg.t - a.msg.t;
    const f = span > 0 ? Math.max(0, Math.min(1, (target - a.msg.t) / span)) : 1;
    const prev = new Map(a.msg.p.map((e) => [e[0], e]));
    return b.msg.p
      .filter((e) => e[0] !== this.you)
      .map((e: SnapshotEntry) => {
        const o = prev.get(e[0]) ?? e;
        // No blending across respawn teleports.
        const jump = Math.abs(e[1] - o[1]) > 1000 || Math.abs(e[2] - o[2]) > 1000;
        const lerp = (i: 1 | 2 | 3 | 4) => (jump ? e[i] : o[i] + (e[i] - o[i]) * f) / 10;
        return { id: e[0], x: lerp(1), y: lerp(2), vx: lerp(3), vy: lerp(4), flags: e[5], checkpoint: e[6] };
      });
  }

  /** Thrown items in flight with their item id (egg, frost egg). */
  projectiles(): Array<{ id: number; x: number; y: number; item: string }> {
    const last = this.snapshots[this.snapshots.length - 1];
    return last ? last.msg.pr.map(([id, x, y, item]) => ({ id, x: x / 10, y: y / 10, item })) : [];
  }


  appearanceOf(id: string): RosterEntry['appearance'] {
    return this.roster.find((r) => r.id === id)?.appearance ?? null;
  }

  /** Display name on the chicken: the chicken's own name if set, else the player's. */
  labelOf(id: string): string {
    return this.appearanceOf(id)?.chickenName ?? this.nameOf(id);
  }

  nameOf(id: string): string {
    return this.roster.find((r) => r.id === id)?.name ?? id;
  }
}
