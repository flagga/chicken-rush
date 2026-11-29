import { Room, ServerError, type AuthContext, type Client } from '@colyseus/core';
import {
  abortRace,
  addPlayer,
  buildSelf,
  buildSnapshot,
  createWorld,
  decodeInput,
  holdInput,
  NO_RACE_INPUT,
  standings,
  startCountdown,
  stepWorld,
  type CompiledLevel,
  type RaceInput,
  type RaceWorld,
  type ResultsMessage,
  type RosterEntry,
  type Standing,
  type WelcomeMessage,
} from '@chicken-rush/game-core';
import { InputMessageSchema, MSG, type GameConfig } from '@chicken-rush/protocol';
import type { EntryProvider } from '../entries.ts';
import type { Metrics } from '../metrics.ts';
import { TicketError, verifyTicket, type TicketClaims } from '../tickets.ts';

export interface RaceRoomDeps {
  config: GameConfig;
  configHash: string;
  levels: ReadonlyMap<string, CompiledLevel>;
  entries: EntryProvider;
  ticketSecret: string;
  metrics: Metrics;
  /** Called once when a race ends (dev mode opens the next race; managed races report to Laravel). */
  onRaceFinished?(raceId: string, standings: Standing[], info: { managed: boolean; aborted: boolean }): void;
}

interface InputChannel {
  queue: Array<{ seq: number; input: RaceInput }>;
  last: RaceInput;
  ack: number;
}

/** Inputs buffered per player; more means the client runs ahead, so the oldest are dropped to bound latency. */
const MAX_QUEUED_INPUTS = 8;
const SNAPSHOT_EVERY_TICKS = 3; // 20 Hz at 60 Hz simulation
const MAX_CATCH_UP_TICKS = 5;
const CLOSE_REPLACED = 4001;
/** Once everybody is connected, wait this long before the intro (late asset loading). */
const ALL_CONNECTED_GRACE_MS = 2000;

export interface RaceRoomOptions {
  raceId?: string;
  levelId?: string;
  /** Created by Laravel with a fixed participant list; starts by itself. Dev races wait for an admin ticket. */
  managed?: boolean;
}

/**
 * One authoritative race. Clients send buttons per tick; the room simulates at a fixed rate and streams
 * snapshots. A ticket for a player who is already in the race takes over that chicken (reconnect / reload),
 * the old connection is closed so there is never parallel control.
 */
export class RaceRoom extends Room {
  static deps: RaceRoomDeps;
  /** Single process: lets the internal API find a race to abort it. */
  static readonly byRace = new Map<string, RaceRoom>();

  override maxClients = 100;
  // Generous: one input per tick plus pings; Colyseus disconnects clients above this.
  override maxMessagesPerSecond = 240;

  private world!: RaceWorld;
  private raceId = '';
  private managed = false;
  private aborted = false;
  private readonly channels = new Map<string, InputChannel>();
  private readonly clientsByPlayer = new Map<string, Client>();
  private startedAt = 0;
  private resultsSent = false;
  private autoStartScheduled = false;

  override onCreate(options: RaceRoomOptions): void {
    const { config, levels, entries } = RaceRoom.deps;
    this.raceId = String(options.raceId ?? 'dev');
    this.managed = options.managed === true;
    const level = levels.get(String(options.levelId ?? 'test-track'));
    if (!level) throw new ServerError(4004, 'unknown level');
    this.world = createWorld(config, level);
    this.setMetadata({ raceId: this.raceId });
    RaceRoom.byRace.set(this.raceId, this);
    RaceRoom.deps.metrics.activeRooms++;

    if (this.managed) {
      // Every participant is in the race from the start; whoever never connects ends as DNF.
      for (const entry of entries.list(this.raceId)) addPlayer(this.world, entry).connected = false;
      this.autoDispose = false;
      this.clock.setTimeout(() => this.begin(), config.race.joinWindowSeconds * 1000);
    }

    this.onMessage(MSG.input, (client, raw: unknown) => this.onInput(client, raw));
    this.onMessage(MSG.ping, (client, sentAt: unknown) => client.send(MSG.pong, { sentAt: typeof sentAt === 'number' ? sentAt : null, tick: this.world.tick }));
    this.onMessage(MSG.start, (client) => {
      if ((client.auth as TicketClaims).admin && !this.managed) this.begin();
    });

    this.startedAt = performance.now();
    this.setSimulationInterval(() => this.runDueTicks(), 5);
  }

  override onAuth(_client: Client, options: { ticket?: unknown }, _context: AuthContext): TicketClaims {
    let claims: TicketClaims;
    try {
      claims = verifyTicket(options.ticket, RaceRoom.deps.ticketSecret);
    } catch (e) {
      throw new ServerError(4401, e instanceof TicketError ? e.message : 'invalid ticket');
    }
    if (claims.race !== this.raceId) throw new ServerError(4403, 'ticket is for another race');
    if (claims.spectator) return claims;
    const inRace = this.world.players.some((p) => p.id === claims.pid);
    // Joining is only possible in the lobby; afterwards only a reconnect to an existing chicken.
    if (!inRace && (this.managed || this.world.phase !== 'lobby')) throw new ServerError(4409, 'race already started');
    if (!inRace && !RaceRoom.deps.entries.get(this.raceId, claims.pid)) throw new ServerError(4404, 'no race entry');
    return claims;
  }

  override onJoin(client: Client, _options: unknown, auth: TicketClaims): void {
    RaceRoom.deps.metrics.connectedClients++;
    if (!auth.spectator) this.bindPlayer(client, auth);
    const welcome: WelcomeMessage = {
      you: auth.spectator ? null : auth.pid,
      admin: auth.admin,
      levelId: this.world.level.level.id,
      configHash: RaceRoom.deps.configHash,
      tickRate: this.world.config.physics.tickRate,
      serverTick: this.world.tick,
      phase: this.world.phase,
      startTick: this.world.startTick,
      introSeconds: this.managed ? this.world.config.race.introSeconds : 0,
      loadout: RaceRoom.deps.entries.get(this.raceId, auth.pid)?.loadout ?? { training: {}, equipped: [] },
      roster: this.roster(),
    };
    client.send(MSG.welcome, welcome);
    if (this.world.phase === 'finished') client.send(MSG.results, this.results());
    this.broadcast(MSG.roster, this.roster());
    if (this.managed && !this.autoStartScheduled && this.world.players.every((p) => p.connected)) {
      this.autoStartScheduled = true;
      this.clock.setTimeout(() => this.begin(), ALL_CONNECTED_GRACE_MS);
    }
  }

  private bindPlayer(client: Client, auth: TicketClaims): void {
    const pid = auth.pid;
    let player = this.world.players.find((p) => p.id === pid);
    if (!player) player = addPlayer(this.world, RaceRoom.deps.entries.get(this.raceId, pid)!);
    const previous = this.clientsByPlayer.get(pid);
    this.clientsByPlayer.set(pid, client);
    if (previous && previous !== client) previous.leave(CLOSE_REPLACED, 'replaced by a newer connection');
    player.connected = true;
    this.channels.set(pid, { queue: [], last: NO_RACE_INPUT, ack: this.channels.get(pid)?.ack ?? -1 });
  }

  override onLeave(client: Client): void {
    RaceRoom.deps.metrics.connectedClients--;
    const auth = client.auth as TicketClaims | undefined;
    const pid = auth?.pid;
    if (pid && !auth.spectator && this.clientsByPlayer.get(pid) === client) {
      this.clientsByPlayer.delete(pid);
      const player = this.world.players.find((p) => p.id === pid);
      if (player) player.connected = false;
      this.channels.delete(pid);
      this.broadcast(MSG.roster, this.roster());
    }
    if (this.world.phase === 'finished' && this.clients.length === 0) void this.disconnect();
  }

  override onDispose(): void {
    RaceRoom.deps.metrics.activeRooms--;
    if (RaceRoom.byRace.get(this.raceId) === this) RaceRoom.byRace.delete(this.raceId);
  }

  /** Admin emergency stop (via Laravel). No results are reported for an aborted race. */
  abort(): void {
    if (this.world.phase === 'finished') return;
    this.aborted = true;
    abortRace(this.world);
  }

  private begin(): void {
    if (this.world.phase !== 'lobby' || this.world.players.length === 0) return;
    startCountdown(this.world, this.managed ? this.world.config.race.introSeconds : 0);
    // A race must survive everyone disconnecting briefly; it is cleaned up once finished and empty.
    // Deliberately not lock(): a locked room is skipped by matchmaking, so a reconnect would create a new race.
    this.autoDispose = false;
    this.sendSnapshots();
  }

  private onInput(client: Client, raw: unknown): void {
    const auth = client.auth as TicketClaims;
    if (auth.spectator) return;
    const pid = auth.pid;
    const channel = this.channels.get(pid);
    const parsed = InputMessageSchema.safeParse(raw);
    if (!channel || this.clientsByPlayer.get(pid) !== client || !parsed.success) {
      RaceRoom.deps.metrics.rejectedMessages++;
      return;
    }
    if (parsed.data.s <= channel.ack || channel.queue.some((q) => q.seq >= parsed.data.s)) return; // stale or duplicate
    channel.queue.push({ seq: parsed.data.s, input: decodeInput(parsed.data) });
    while (channel.queue.length > MAX_QUEUED_INPUTS) {
      const dropped = channel.queue.shift()!;
      channel.ack = dropped.seq;
      RaceRoom.deps.metrics.droppedInputs++;
    }
  }

  /** Runs as many fixed ticks as wall-clock time demands, so timer jitter does not slow the race down. */
  private runDueTicks(): void {
    const rate = this.world.config.physics.tickRate;
    const due = Math.floor(((performance.now() - this.startedAt) * rate) / 1000) - this.world.tick;
    const n = Math.min(due, MAX_CATCH_UP_TICKS);
    if (due > MAX_CATCH_UP_TICKS) {
      // Far behind (e.g. process paused): skip ahead instead of fast-forwarding the race.
      this.startedAt += ((due - n) * 1000) / rate;
    }
    for (let i = 0; i < n; i++) {
      if (i > 0) RaceRoom.deps.metrics.catchUpTicks++;
      this.tick();
    }
  }

  private tick(): void {
    const t0 = performance.now();
    const inputs = new Map<string, RaceInput>();
    for (const [pid, ch] of this.channels) {
      const next = ch.queue.shift();
      if (next) {
        ch.last = next.input;
        ch.ack = next.seq;
        inputs.set(pid, next.input);
      } else {
        inputs.set(pid, holdInput(ch.last));
      }
    }
    if (this.world.phase !== 'finished') stepWorld(this.world, inputs);
    if (this.world.tick % SNAPSHOT_EVERY_TICKS === 0 || (this.world.phase === 'finished' && !this.resultsSent)) this.sendSnapshots();
    if (this.world.phase === 'finished' && !this.resultsSent) {
      this.resultsSent = true;
      const final = standings(this.world);
      RaceRoom.deps.onRaceFinished?.(this.raceId, final, { managed: this.managed, aborted: this.aborted });
      this.broadcast(MSG.results, this.results());
      // Spectators may stay a while; then the room goes away (results live in Laravel).
      this.clock.setTimeout(() => void this.disconnect(), 30 * 60 * 1000);
    }
    RaceRoom.deps.metrics.recordTick(performance.now() - t0);
  }

  private sendSnapshots(): void {
    const order = standings(this.world).map((s) => s.id);
    this.broadcast(MSG.snapshot, buildSnapshot(this.world, order));
    this.world.events = [];
    for (const [pid, client] of this.clientsByPlayer) {
      const player = this.world.players.find((p) => p.id === pid);
      const ch = this.channels.get(pid);
      if (player && ch) client.send(MSG.self, buildSelf(player, ch.ack, this.world.tick));
    }
    RaceRoom.deps.metrics.snapshotsSent++;
  }

  private roster(): RosterEntry[] {
    return this.world.players.map((p) => ({ id: p.id, name: p.name, connected: p.connected, appearance: RaceRoom.deps.entries.get(this.raceId, p.id)?.appearance ?? null }));
  }

  private results(): ResultsMessage {
    return { standings: standings(this.world), aborted: this.aborted };
  }

  /** For tests and the health endpoint. */
  get raceWorld(): RaceWorld {
    return this.world;
  }
}
