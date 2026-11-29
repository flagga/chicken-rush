import { INPUT_BITS, PLAYER_FLAGS, type AppearanceData, type InputMessage } from '@chicken-rush/protocol';
import type { PlayerState } from './player.ts';
import type { CombatState, RaceEvent, RacePhase, RacePlayer, RaceWorld, Standing } from './world.ts';
import type { Loadout } from './stats.ts';
import { NO_RACE_INPUT, type RaceInput } from './world.ts';

export function encodeInput(seq: number, input: RaceInput): InputMessage {
  let b = 0;
  if (input.left) b |= INPUT_BITS.left;
  if (input.right) b |= INPUT_BITS.right;
  if (input.jump) b |= INPUT_BITS.jump;
  if (input.sprint) b |= INPUT_BITS.sprint;
  if (input.flap) b |= INPUT_BITS.flap;
  return input.item ? { s: seq, b, i: input.item } : { s: seq, b };
}

export function decodeInput(msg: InputMessage): RaceInput {
  return {
    left: (msg.b & INPUT_BITS.left) !== 0,
    right: (msg.b & INPUT_BITS.right) !== 0,
    jump: (msg.b & INPUT_BITS.jump) !== 0,
    sprint: (msg.b & INPUT_BITS.sprint) !== 0,
    flap: (msg.b & INPUT_BITS.flap) !== 0,
    item: msg.i ?? null,
  };
}

/** [id, x*10, y*10, vx*10, vy*10, flags, checkpoint] — integers keep msgpack frames small. */
export type SnapshotEntry = [string, number, number, number, number, number, number];

export interface SnapshotMessage {
  /** Server tick after which this state was taken. */
  t: number;
  ph: RacePhase;
  st: number | null;
  p: SnapshotEntry[];
  /** Projectiles: [id, x*10, y*10]. */
  pr: Array<[number, number, number]>;
  /** Banana peels: [id, x*10, y*10]. */
  tr: Array<[number, number, number]>;
  /** Player ids in current race order. */
  rk: string[];
  ev?: RaceEvent[];
}

/** Private, per-client: authoritative own state for prediction/reconciliation plus private inventory. */
export interface SelfMessage {
  /** Last input sequence number the server has applied. */
  ack: number;
  t: number;
  s: PlayerState;
  c: CombatState;
  inv: Record<string, number>;
}

export interface RosterEntry {
  id: string;
  name: string;
  connected: boolean;
  /** Look and visible equipment; null in dev races. */
  appearance: AppearanceData | null;
}

export interface WelcomeMessage {
  /** Own player id; null for spectators. */
  you: string | null;
  admin: boolean;
  levelId: string;
  configHash: string;
  tickRate: number;
  serverTick: number;
  phase: RacePhase;
  startTick: number | null;
  /** Seconds of camera fly-over at the start of the countdown. */
  introSeconds: number;
  loadout: Loadout;
  roster: RosterEntry[];
}

export interface ResultsMessage {
  standings: Standing[];
  aborted: boolean;
}

export function playerFlags(p: RacePlayer): number {
  const s = p.state;
  const c = p.combat;
  let f = 0;
  if (s.grounded) f |= PLAYER_FLAGS.grounded;
  if (s.facing < 0) f |= PLAYER_FLAGS.facingLeft;
  if (s.sprinting) f |= PLAYER_FLAGS.sprinting;
  if (s.status === 'dead') f |= PLAYER_FLAGS.dead;
  if (s.status === 'finished') f |= PLAYER_FLAGS.finished;
  if (!p.connected) f |= PLAYER_FLAGS.disconnected;
  if (s.gliding) f |= PLAYER_FLAGS.gliding;
  if (c.protection > 0) f |= PLAYER_FLAGS.protected;
  if (c.bubble > 0) f |= PLAYER_FLAGS.bubble;
  if (c.shield > 0) f |= PLAYER_FLAGS.shield;
  if (c.knockback > 0) f |= PLAYER_FLAGS.knockback;
  if (c.nitro > 0) f |= PLAYER_FLAGS.nitro;
  if (c.slowed > 0) f |= PLAYER_FLAGS.slowed;
  if (c.parachute > 0) f |= PLAYER_FLAGS.parachute;
  return f;
}

const q = (n: number) => Math.round(n * 10);

export function buildSnapshot(world: RaceWorld, rankOrder: string[]): SnapshotMessage {
  const msg: SnapshotMessage = {
    t: world.tick,
    ph: world.phase,
    st: world.startTick,
    p: world.players.map((p) => [p.id, q(p.state.x), q(p.state.y), q(p.state.vx), q(p.state.vy), playerFlags(p), p.state.checkpoint]),
    pr: world.projectiles.map((pr) => [pr.id, q(pr.x), q(pr.y)]),
    tr: world.traps.map((t) => [t.id, q(t.x), q(t.y)]),
    rk: rankOrder,
  };
  if (world.events.length > 0) msg.ev = [...world.events];
  return msg;
}

export function buildSelf(p: RacePlayer, ack: number, tick: number): SelfMessage {
  return { ack, t: tick, s: { ...p.state }, c: { ...p.combat }, inv: { ...p.inventory } };
}

/** Repeat the last held buttons when a client's input for a tick is missing, but never re-fire one-shot actions. */
export function holdInput(last: RaceInput): RaceInput {
  return { ...last, item: null };
}

export { NO_RACE_INPUT };
