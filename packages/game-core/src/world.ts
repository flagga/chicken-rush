import type { GameConfig, SpecialEffect } from '@chicken-rush/protocol';
import { overlaps, type Rect } from './geometry.ts';
import type { CompiledLevel } from './level-runtime.ts';
import {
  colliderRect,
  createPlayer,
  jumpVelocity,
  moveHorizontal,
  NO_INPUT,
  NO_MODIFIERS,
  stepPlayer,
  type InputFrame,
  type PlayerModifiers,
  type PlayerState,
  type SimContext,
} from './player.ts';
import { computeEffectiveStats, type Loadout } from './stats.ts';

/**
 * Authoritative multiplayer race: several chickens, combat, items and race phases on top of `stepPlayer`.
 * Runs on the game server (and locally for training); deterministic for identical inputs.
 * Clients only predict their own `stepPlayer`.
 */

export interface RaceInput extends InputFrame {
  /** Wing flap button (edge-triggered inside the world). */
  flap: boolean;
  /** Special item to use on this tick, or null. */
  item: string | null;
}

export const NO_RACE_INPUT: RaceInput = Object.freeze({ ...NO_INPUT, flap: false, item: null });

export interface CombatState {
  flapCooldown: number;
  itemCooldown: number;
  /** Immune to opponent hits (after a knockback or a respawn). */
  protection: number;
  shield: number;
  helmetCharges: number;
  /** Reduced control so a knockback / slip / pull is not cancelled instantly by acceleration. */
  knockback: number;
  knockbackControl: number;
  nitro: number;
  nitroMultiplier: number;
  nitroMaxTotal: number;
  slowed: number;
  slowMultiplier: number;
  hitsDealt: number;
  hitsTaken: number;
}

export interface RacePlayer {
  id: string;
  name: string;
  ctx: SimContext;
  state: PlayerState;
  combat: CombatState;
  inventory: Record<string, number>;
  /** Disconnected chickens stay in place, receive no input and are neither solid nor targetable. */
  connected: boolean;
  prevFlap: boolean;
}

type ThrowHit = Extract<SpecialEffect, { type: 'throw' }>['onHit'];

/** A thrown item in flight; every kind flies the same (combat.projectile), only `onHit` differs. */
export interface Projectile {
  id: number;
  owner: string;
  /** Item id, so clients draw the right projectile. */
  item: string;
  x: number;
  y: number;
  vx: number;
  traveled: number;
  range: number;
  onHit: ThrowHit;
}

export type RacePhase = 'lobby' | 'countdown' | 'running' | 'finished';

export type BlockReason = 'protection' | 'shield' | 'helmet';

export type RaceEvent =
  | { type: 'hit'; by: string; target: string; source: string }
  | { type: 'blocked'; by: string; target: string; source: string; with: BlockReason }
  | { type: 'item'; id: string; item: string }
  /** `range`: how far this flap reached (px in front of the body), so clients can draw it. */
  | { type: 'flap'; id: string; range: number }
  | { type: 'death'; id: string }
  /** `rank` 1 = first chicken over the line (the Golden Chicken on the full track). */
  | { type: 'finish'; id: string; ms: number; rank: number }
  | { type: 'raceEnd' };

export interface RaceWorld {
  config: GameConfig;
  level: CompiledLevel;
  /** Index of the next tick to simulate. */
  tick: number;
  phase: RacePhase;
  /** Tick at which the countdown ends and inputs start counting. */
  startTick: number | null;
  endTick: number | null;
  /** Sorted by id so iteration (and therefore the simulation) is deterministic. */
  players: RacePlayer[];
  projectiles: Projectile[];
  nextEntityId: number;
  /** Accumulated since the consumer last cleared it (snapshot / commentary feed). */
  events: RaceEvent[];
  /** Tick since which no chicken still racing has been connected (null while someone is). */
  abandonedSince: number | null;
}

export interface PlayerEntry {
  id: string;
  name: string;
  loadout: Loadout;
  inventory: Record<string, number>;
}

type HitEffect = { kind: 'knockback'; vx: number; vy: number; control: number; duration: number } | { kind: 'slow'; duration: number; multiplier: number };

const KNOCKBACK_CONTROL = 0.15;
const KNOCKBACK_SECONDS = 0.35;
/** Max px per tick two overlapping chickens are pushed apart: you can squeeze past, but not instantly. */
const MAX_SEPARATION_PUSH = 1.5;
const PROJECTILE_SIZE = 12;

export function createWorld(config: GameConfig, level: CompiledLevel): RaceWorld {
  return { config, level, tick: 0, phase: 'lobby', startTick: null, endTick: null, players: [], projectiles: [], nextEntityId: 1, events: [], abandonedSince: null };
}

function freshCombat(helmetCharges: number): CombatState {
  return {
    flapCooldown: 0,
    itemCooldown: 0,
    protection: 0,
    shield: 0,
    helmetCharges,
    knockback: 0,
    knockbackControl: KNOCKBACK_CONTROL,
    nitro: 0,
    nitroMultiplier: 1,
    // Only read while the effect is active; finite values so the state survives msgpack/JSON to the client.
    nitroMaxTotal: 1,
    slowed: 0,
    slowMultiplier: 1,
    hitsDealt: 0,
    hitsTaken: 0,
  };
}

export function addPlayer(world: RaceWorld, entry: PlayerEntry): RacePlayer {
  if (world.players.some((p) => p.id === entry.id)) throw new Error(`player ${entry.id} already in race`);
  const stats = computeEffectiveStats(world.config, entry.loadout);
  const ctx: SimContext = { config: world.config, level: world.level, stats };
  const inventory: Record<string, number> = {};
  for (const [item, count] of Object.entries(entry.inventory)) {
    if (!world.config.specialItems.some((s) => s.id === item)) throw new Error(`unknown special item ${item}`);
    if (Number.isInteger(count) && count > 0) inventory[item] = count;
  }
  const player: RacePlayer = { id: entry.id, name: entry.name, ctx, state: createPlayer(ctx), combat: freshCombat(stats.absorbHits), inventory, connected: true, prevFlap: false };
  world.players.push(player);
  world.players.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return player;
}

/** Starts the countdown; `introSeconds` adds the camera fly-over before "3, 2, 1" (inputs ignored throughout). */
export function startCountdown(world: RaceWorld, introSeconds = 0): void {
  if (world.phase !== 'lobby') throw new Error(`cannot start from phase ${world.phase}`);
  world.phase = 'countdown';
  world.startTick = world.tick + Math.round((introSeconds + world.config.race.countdownSeconds) * world.config.physics.tickRate);
}

/** Emergency stop by the admin: the race ends now, nobody else can finish. */
export function abortRace(world: RaceWorld): void {
  if (world.phase === 'finished') return;
  world.phase = 'finished';
  world.endTick = world.tick;
  world.events.push({ type: 'raceEnd' });
}

export function raceElapsedMs(world: RaceWorld, tick = world.tick): number {
  if (world.startTick === null || tick <= world.startTick) return 0;
  return ((tick - world.startTick) * 1000) / world.config.physics.tickRate;
}

/** Advances the race by one fixed tick. Missing inputs count as "no buttons pressed". */
export function stepWorld(world: RaceWorld, inputs: ReadonlyMap<string, RaceInput>): void {
  const t = world.tick;
  const dt = 1 / world.config.physics.tickRate;
  if (world.phase === 'countdown' && world.startTick !== null && t >= world.startTick) world.phase = 'running';
  const running = world.phase === 'running';

  for (const p of world.players) {
    decayTimers(p.combat, dt);
    if (!p.connected || p.state.status === 'finished') continue;
    const input = running ? (inputs.get(p.id) ?? NO_RACE_INPUT) : NO_RACE_INPUT;

    const flapPressed = input.flap && !p.prevFlap;
    p.prevFlap = input.flap;
    if (running && p.state.status === 'alive') {
      if (flapPressed) flap(world, p);
      if (input.item) useItem(world, p, input.item);
    }

    const before = p.state.status;
    stepPlayer(p.state, input, p.ctx, t, modifiers(p));
    // Re-read: TypeScript narrowed `status` above, but stepPlayer mutates it.
    const after = p.state.status as PlayerState['status'];
    if (before === 'dead' && after === 'alive') onRespawn(world, p);
    if (before === 'alive' && after === 'dead') world.events.push({ type: 'death', id: p.id });
    if (after === 'finished' && p.state.finishTick === t + 1) {
      const rank = world.players.filter((q) => q.state.status === 'finished').length;
      world.events.push({ type: 'finish', id: p.id, ms: raceElapsedMs(world, t + 1), rank });
    }
  }

  if (running && raceElapsedMs(world, t + 1) >= world.config.race.startGhostSeconds * 1000) separateChickens(world);
  updateProjectiles(world, dt);

  if (running) checkRaceEnd(world, t + 1);
  world.tick = t + 1;
}

function decayTimers(c: CombatState, dt: number): void {
  for (const key of ['flapCooldown', 'itemCooldown', 'protection', 'shield', 'knockback', 'nitro', 'slowed'] as const) {
    c[key] = Math.max(0, c[key] - dt);
  }
}

export function modifiers(p: RacePlayer): PlayerModifiers {
  const c = p.combat;
  if (c.nitro === 0 && c.knockback === 0 && c.slowed === 0) return NO_MODIFIERS;
  const base = p.ctx.config.attributes.list.find((a) => a.id === 'speed')!.base;
  // Nitro has its own temporary cap relative to the base chicken, independent of the permanent +35 %.
  let speedMultiplier = c.nitro > 0 ? Math.min(c.nitroMultiplier, (c.nitroMaxTotal * base) / p.ctx.stats.speed) : 1;
  if (c.slowed > 0) speedMultiplier *= c.slowMultiplier;
  return {
    speedMultiplier,
    controlMultiplier: c.knockback > 0 ? c.knockbackControl : 1,
  };
}

/** Effects end with a respawn; used items are not refunded. */
function onRespawn(world: RaceWorld, p: RacePlayer): void {
  const kept = { hitsDealt: p.combat.hitsDealt, hitsTaken: p.combat.hitsTaken, helmetCharges: p.combat.helmetCharges, flapCooldown: p.combat.flapCooldown, itemCooldown: p.combat.itemCooldown };
  p.combat = { ...freshCombat(0), ...kept, protection: world.config.combat.respawnProtection };
}

function isTargetable(p: RacePlayer): boolean {
  return p.connected && p.state.status === 'alive';
}

function center(p: RacePlayer): { x: number; y: number } {
  const { width, height } = p.ctx.config.physics.collider;
  return { x: p.state.x + width / 2, y: p.state.y + height / 2 };
}

function flap(world: RaceWorld, attacker: RacePlayer): void {
  const c = attacker.combat;
  const cfg = world.config.combat.flap;
  // Wing power (Flügelstärke): further, harder, and ready again sooner.
  const power = attacker.ctx.stats.wingPower;
  const range = cfg.range * power;
  if (c.flapCooldown > 0) return;
  c.flapCooldown = cfg.cooldown / power;
  world.events.push({ type: 'flap', id: attacker.id, range });
  const body = colliderRect(attacker.state, attacker.ctx);
  const facing = attacker.state.facing;
  const reach: Rect = {
    x: facing > 0 ? body.x + body.w / 2 : body.x - range,
    y: body.y - 8,
    w: body.w / 2 + range,
    h: body.h + 16,
  };
  const from = center(attacker).x;
  const targets = world.players
    .filter((t) => t !== attacker && isTargetable(t) && overlaps(reach, colliderRect(t.state, t.ctx)))
    .sort((a, b) => Math.abs(center(a).x - from) - Math.abs(center(b).x - from) || (a.id < b.id ? -1 : 1))
    .slice(0, cfg.maxTargets);
  for (const target of targets) applyHit(world, attacker, target, knockback(target, cfg.knockbackX * power, cfg.knockbackY * power), 'flap');
}

/**
 * A hit always throws the victim back against its own running direction (facing when standing), whichever side the
 * attack came from: a hit from behind must cost time, not push the victim ahead.
 */
function knockback(target: RacePlayer, x: number, y: number): HitEffect {
  const dir = -(Math.sign(target.state.vx) || target.state.facing);
  return { kind: 'knockback', vx: dir * x, vy: y, control: KNOCKBACK_CONTROL, duration: KNOCKBACK_SECONDS };
}

function useItem(world: RaceWorld, p: RacePlayer, itemId: string): void {
  const c = p.combat;
  const item = world.config.specialItems.find((s) => s.id === itemId);
  if (!item || (p.inventory[itemId] ?? 0) <= 0 || c.itemCooldown > 0) return;
  if (!applyItemEffect(world, p, itemId, item.effect)) return;
  p.inventory[itemId] = p.inventory[itemId]! - 1;
  c.itemCooldown = world.config.combat.itemCooldown;
  world.events.push({ type: 'item', id: p.id, item: itemId });
}

/** Returns false if the item cannot be used right now (it is then not consumed). */
function applyItemEffect(world: RaceWorld, p: RacePlayer, itemId: string, effect: SpecialEffect): boolean {
  const c = p.combat;
  switch (effect.type) {
    case 'throw': {
      const ctr = center(p);
      const facing = p.state.facing;
      const { speed, range } = world.config.combat.projectile;
      world.projectiles.push({
        id: world.nextEntityId++,
        owner: p.id,
        item: itemId,
        x: ctr.x + facing * (p.ctx.config.physics.collider.width / 2 + 2),
        y: ctr.y - 4,
        vx: facing * speed,
        traveled: 0,
        range,
        onHit: effect.onHit,
      });
      return true;
    }
    case 'shield':
      c.shield = effect.duration;
      return true;
    case 'speed_boost':
      // Same-kind effects refresh instead of stacking.
      c.nitro = effect.duration;
      c.nitroMultiplier = effect.multiplier;
      c.nitroMaxTotal = effect.maxTotalMultiplier;
      return true;
    case 'air_jump': {
      // A full jump right now, from the ground or in mid-air. Not cut short when the jump key is not held.
      const s = p.state;
      const phys = p.ctx.config.physics;
      s.vy = -jumpVelocity(phys.gravity, p.ctx.stats.jumpHeight, 1 / phys.tickRate);
      s.grounded = false;
      s.groundPlatform = null;
      s.coyoteTimer = 0;
      s.jumpRising = false;
      return true;
    }
  }
}

/** Resolves an opponent hit. Defensive effects always win over the attack. */
function applyHit(world: RaceWorld, attacker: RacePlayer, target: RacePlayer, effect: HitEffect, source: string): boolean {
  const c = target.combat;
  const blocked = (w: BlockReason) => {
    world.events.push({ type: 'blocked', by: attacker.id, target: target.id, source, with: w });
    return false;
  };
  if (c.protection > 0) return blocked('protection');
  if (c.shield > 0) {
    c.shield = 0;
    c.protection = world.config.combat.knockbackProtection;
    return blocked('shield');
  }
  if (c.helmetCharges > 0) {
    c.helmetCharges--;
    c.protection = world.config.combat.knockbackProtection;
    return blocked('helmet');
  }
  if (effect.kind === 'knockback') {
    const s = target.state;
    s.vx = effect.vx;
    s.vy = -effect.vy;
    s.grounded = false;
    s.groundPlatform = null;
    s.jumpRising = false;
    c.knockback = effect.duration;
    c.knockbackControl = effect.control;
    c.protection = world.config.combat.knockbackProtection;
  } else {
    c.slowed = effect.duration;
    c.slowMultiplier = effect.multiplier;
  }
  c.hitsTaken++;
  attacker.combat.hitsDealt++;
  world.events.push({ type: 'hit', by: attacker.id, target: target.id, source });
  return true;
}

/** Soft collision: overlapping chickens drift apart a little each tick, so nobody can be blocked permanently. */
function separateChickens(world: RaceWorld): void {
  const active = world.players.filter(isTargetable);
  const w = world.config.physics.collider.width;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]!;
      const b = active[j]!;
      if (!overlaps(colliderRect(a.state, a.ctx), colliderRect(b.state, b.ctx))) continue;
      const overlapX = Math.min(a.state.x + w - b.state.x, b.state.x + w - a.state.x);
      const push = Math.min(overlapX / 2, MAX_SEPARATION_PUSH);
      const dir = a.state.x < b.state.x || (a.state.x === b.state.x && a.id < b.id) ? -1 : 1;
      moveHorizontal(a.state, dir * push, a.ctx);
      moveHorizontal(b.state, -dir * push, b.ctx);
    }
  }
}

function updateProjectiles(world: RaceWorld, dt: number): void {
  const { width: W, height: H } = world.level.level.bounds;
  world.projectiles = world.projectiles.filter((pr) => {
    const step = pr.vx * dt;
    pr.x += step;
    pr.traveled += Math.abs(step);
    if (pr.traveled > pr.range || pr.x < 0 || pr.x > W || pr.y > H) return false;
    const box: Rect = { x: pr.x - PROJECTILE_SIZE / 2, y: pr.y - PROJECTILE_SIZE / 2, w: PROJECTILE_SIZE, h: PROJECTILE_SIZE };
    if (world.level.fullSolids.some((s) => overlaps(box, s))) return false;
    const owner = world.players.find((p) => p.id === pr.owner)!;
    for (const target of world.players) {
      if (target.id === pr.owner || !isTargetable(target)) continue;
      if (overlaps(box, colliderRect(target.state, target.ctx))) {
        const hit = pr.onHit;
        applyHit(world, owner, target, hit.kind === 'knockback' ? knockback(target, hit.x, hit.y) : { kind: 'slow', duration: hit.duration, multiplier: hit.multiplier }, pr.item);
        return false;
      }
    }
    return true;
  });
}

function checkRaceEnd(world: RaceWorld, nextTick: number): void {
  const limit = world.startTick! + Math.round(world.config.race.timeLimitSeconds * world.config.physics.tickRate);
  const unfinished = world.players.filter((p) => p.state.status !== 'finished');
  // Nobody still racing connected: only ends after a grace period, so a reload, a network hiccup or players still on
  // their way into the race do not end it for everyone.
  if (unfinished.length > 0 && unfinished.every((p) => !p.connected)) world.abandonedSince ??= nextTick;
  else world.abandonedSince = null;
  const abandoned = world.abandonedSince !== null && nextTick - world.abandonedSince >= Math.round(world.config.race.abandonGraceSeconds * world.config.physics.tickRate);
  // Ends when everyone finished, nobody who could still finish was connected for the grace period, or the time limit is hit.
  if (unfinished.length === 0 || abandoned || nextTick >= limit) {
    world.phase = 'finished';
    world.endTick = nextTick;
    world.events.push({ type: 'raceEnd' });
  }
}

export interface Standing {
  id: string;
  name: string;
  rank: number;
  status: 'finished' | 'racing' | 'dnf';
  finishMs: number | null;
  checkpoint: number;
  progress: number;
  deaths: number;
  hitsDealt: number;
  hitsTaken: number;
}

/**
 * Finishers by finish tick (exact ties share the rank), then everyone else by validated progress:
 * checkpoints first, then distance along the progress path. Not raw x, so alternative routes compare fairly.
 */
export function standings(world: RaceWorld): Standing[] {
  const over = world.phase === 'finished';
  const sorted = [...world.players].sort((a, b) => {
    const fa = a.state.finishTick;
    const fb = b.state.finishTick;
    if (fa !== null && fb !== null) return fa - fb || (a.id < b.id ? -1 : 1);
    if (fa !== null) return -1;
    if (fb !== null) return 1;
    return b.state.checkpoint - a.state.checkpoint || b.state.progress - a.state.progress || (a.id < b.id ? -1 : 1);
  });
  const result: Standing[] = [];
  sorted.forEach((p, i) => {
    const prev = result[i - 1];
    const sharesRank = prev && p.state.finishTick !== null && sorted[i - 1]!.state.finishTick === p.state.finishTick;
    result.push({
      id: p.id,
      name: p.name,
      rank: sharesRank ? prev.rank : i + 1,
      status: p.state.finishTick !== null ? 'finished' : over ? 'dnf' : 'racing',
      finishMs: p.state.finishTick !== null ? raceElapsedMs(world, p.state.finishTick) : null,
      checkpoint: p.state.checkpoint,
      progress: Math.round(p.state.progress),
      deaths: p.state.deaths,
      hitsDealt: p.combat.hitsDealt,
      hitsTaken: p.combat.hitsTaken,
    });
  });
  return result;
}
