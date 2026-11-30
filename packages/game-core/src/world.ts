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
  /** Power corn: flaps without cooldown while this runs. */
  flapFrenzy: number;
  itemCooldown: number;
  /** Immune to opponent hits (after a knockback or a respawn). */
  protection: number;
  bubble: number;
  shield: number;
  helmetCharges: number;
  /** Reduced control so a knockback / slip / pull is not cancelled instantly by acceleration. */
  knockback: number;
  knockbackControl: number;
  nitro: number;
  nitroMultiplier: number;
  nitroMaxTotal: number;
  parachute: number;
  parachuteFallSpeed: number;
  slowed: number;
  slowMultiplier: number;
  /** Feather storm on the screen edge (client-side visual only). */
  vision: number;
  /** Angel feather: one extra air jump kept for later (max one). */
  reservedAirJumps: number;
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

export interface Projectile {
  id: number;
  owner: string;
  x: number;
  y: number;
  vx: number;
  traveled: number;
  range: number;
  knockbackX: number;
  knockbackY: number;
}

/** Banana peel on the ground; the first opponent touching it slips. */
export interface Trap {
  id: number;
  owner: string;
  x: number;
  y: number;
  ttl: number;
  slipDuration: number;
}

export type RacePhase = 'lobby' | 'countdown' | 'running' | 'finished';

export type BlockReason = 'protection' | 'bubble' | 'shield' | 'helmet';

export type RaceEvent =
  | { type: 'hit'; by: string; target: string; source: string }
  | { type: 'blocked'; by: string; target: string; source: string; with: BlockReason }
  | { type: 'item'; id: string; item: string }
  /** `range`: how far this flap reached (px in front of the body), so clients can draw it. */
  | { type: 'flap'; id: string; range: number }
  | { type: 'death'; id: string }
  | { type: 'finish'; id: string; ms: number }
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
  traps: Trap[];
  nextEntityId: number;
  /** Accumulated since the consumer last cleared it (snapshot / commentary feed). */
  events: RaceEvent[];
}

export interface PlayerEntry {
  id: string;
  name: string;
  loadout: Loadout;
  inventory: Record<string, number>;
}

type HitEffect =
  | { kind: 'knockback'; vx: number; vy: number; control: number; duration: number }
  | { kind: 'slow'; duration: number; multiplier: number }
  | { kind: 'vision'; duration: number };

const KNOCKBACK_CONTROL = 0.15;
const KNOCKBACK_SECONDS = 0.35;
/** Max px per tick two overlapping chickens are pushed apart: you can squeeze past, but not instantly. */
const MAX_SEPARATION_PUSH = 1.5;
const PROJECTILE_SIZE = 12;
const TRAP_SIZE = { w: 24, h: 10 };
/** Bananas may not be dropped this close to the spawn or the finish. */
const TRAP_FORBIDDEN_RADIUS = 160;
/** Vertical tolerance for "in front of me" targeting (freeze, rope). */
const AIM_BAND = 60;

export function createWorld(config: GameConfig, level: CompiledLevel): RaceWorld {
  return { config, level, tick: 0, phase: 'lobby', startTick: null, endTick: null, players: [], projectiles: [], traps: [], nextEntityId: 1, events: [] };
}

function freshCombat(helmetCharges: number): CombatState {
  return {
    flapCooldown: 0,
    flapFrenzy: 0,
    itemCooldown: 0,
    protection: 0,
    bubble: 0,
    shield: 0,
    helmetCharges,
    knockback: 0,
    knockbackControl: KNOCKBACK_CONTROL,
    nitro: 0,
    nitroMultiplier: 1,
    // Only read while the effect is active; finite values so the state survives msgpack/JSON to the client.
    nitroMaxTotal: 1,
    parachute: 0,
    parachuteFallSpeed: 0,
    slowed: 0,
    slowMultiplier: 1,
    vision: 0,
    reservedAirJumps: 0,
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
      if (flapPressed) flap(world, p, world.config.combat.flap.knockbackX, world.config.combat.flap.knockbackY, true, 'flap');
      if (input.item) useItem(world, p, input.item);
      useReservedAirJump(p, input);
    }

    const before = p.state.status;
    stepPlayer(p.state, input, p.ctx, t, modifiers(p));
    // Re-read: TypeScript narrowed `status` above, but stepPlayer mutates it.
    const after = p.state.status as PlayerState['status'];
    if (before === 'dead' && after === 'alive') onRespawn(world, p);
    if (before === 'alive' && after === 'dead') world.events.push({ type: 'death', id: p.id });
    if (after === 'finished' && p.state.finishTick === t + 1) {
      world.events.push({ type: 'finish', id: p.id, ms: raceElapsedMs(world, t + 1) });
    }
  }

  if (running && raceElapsedMs(world, t + 1) >= world.config.race.startGhostSeconds * 1000) separateChickens(world);
  updateProjectiles(world, dt);
  updateTraps(world, dt);

  if (running) checkRaceEnd(world, t + 1);
  world.tick = t + 1;
}

function decayTimers(c: CombatState, dt: number): void {
  for (const key of ['flapCooldown', 'flapFrenzy', 'itemCooldown', 'protection', 'bubble', 'shield', 'knockback', 'nitro', 'parachute', 'slowed', 'vision'] as const) {
    c[key] = Math.max(0, c[key] - dt);
  }
}

export function modifiers(p: RacePlayer): PlayerModifiers {
  const c = p.combat;
  if (c.nitro === 0 && c.knockback === 0 && c.parachute === 0 && c.slowed === 0) return NO_MODIFIERS;
  const base = p.ctx.config.attributes.list.find((a) => a.id === 'speed')!.base;
  // Nitro has its own temporary cap relative to the base chicken, independent of the permanent +35 %.
  let speedMultiplier = c.nitro > 0 ? Math.min(c.nitroMultiplier, (c.nitroMaxTotal * base) / p.ctx.stats.speed) : 1;
  if (c.slowed > 0) speedMultiplier *= c.slowMultiplier;
  return {
    speedMultiplier,
    controlMultiplier: c.knockback > 0 ? c.knockbackControl : 1,
    maxFallSpeed: c.parachute > 0 ? c.parachuteFallSpeed : null,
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

/** Nearest opponent in front of `p` within `range` (horizontal), roughly at the same height. */
function nearestInFront(world: RaceWorld, p: RacePlayer, range: number): RacePlayer | undefined {
  const from = center(p);
  return world.players
    .filter((t) => t !== p && isTargetable(t))
    .map((t) => ({ t, dx: (center(t).x - from.x) * p.state.facing, dy: Math.abs(center(t).y - from.y) }))
    .filter(({ dx, dy }) => dx > 0 && dx <= range && dy <= AIM_BAND)
    .sort((a, b) => a.dx - b.dx || (a.t.id < b.t.id ? -1 : 1))[0]?.t;
}

function flap(world: RaceWorld, attacker: RacePlayer, kbX: number, kbY: number, usesCooldown: boolean, source: string): void {
  const c = attacker.combat;
  const cfg = world.config.combat.flap;
  // Wing power (Flügelstärke): further, harder, and ready again sooner.
  const power = attacker.ctx.stats.wingPower;
  const range = cfg.range * power;
  if (usesCooldown) {
    if (c.flapCooldown > 0 && c.flapFrenzy <= 0) return;
    c.flapCooldown = c.flapFrenzy > 0 ? 0 : cfg.cooldown / power;
  }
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
  for (const target of targets) applyHit(world, attacker, target, knockback(facing * kbX * power, kbY * power), source);
}

function knockback(vx: number, vy: number, control = KNOCKBACK_CONTROL, duration = KNOCKBACK_SECONDS): HitEffect {
  return { kind: 'knockback', vx, vy, control, duration };
}

function useItem(world: RaceWorld, p: RacePlayer, itemId: string): void {
  const c = p.combat;
  const item = world.config.specialItems.find((s) => s.id === itemId);
  if (!item || (p.inventory[itemId] ?? 0) <= 0 || c.itemCooldown > 0) return;
  if (!applyItemEffect(world, p, item.effect)) return;
  p.inventory[itemId] = p.inventory[itemId]! - 1;
  c.itemCooldown = world.config.combat.itemCooldown;
  world.events.push({ type: 'item', id: p.id, item: itemId });
}

/** Returns false if the item cannot be used right now (it is then not consumed). */
function applyItemEffect(world: RaceWorld, p: RacePlayer, effect: SpecialEffect): boolean {
  const c = p.combat;
  const ctr = center(p);
  const facing = p.state.facing;
  switch (effect.type) {
    case 'flap_frenzy':
      p.combat.flapFrenzy = effect.duration;
      p.combat.flapCooldown = 0;
      return true;
    case 'speed_boost':
      // Same-kind effects refresh instead of stacking.
      c.nitro = effect.duration;
      c.nitroMultiplier = effect.multiplier;
      c.nitroMaxTotal = effect.maxTotalMultiplier;
      return true;
    case 'protection_bubble':
      c.bubble = effect.duration;
      return true;
    case 'shield':
      c.shield = effect.duration;
      return true;
    case 'extra_air_jump':
      if (c.reservedAirJumps >= effect.maxReserved) return false;
      c.reservedAirJumps++;
      return true;
    case 'parachute':
      c.parachute = effect.duration;
      c.parachuteFallSpeed = effect.maxFallSpeed;
      return true;
    case 'projectile':
      world.projectiles.push({
        id: world.nextEntityId++,
        owner: p.id,
        x: ctr.x + facing * (p.ctx.config.physics.collider.width / 2 + 2),
        y: ctr.y - 4,
        vx: facing * effect.speed,
        traveled: 0,
        range: effect.range,
        knockbackX: effect.knockbackX,
        knockbackY: effect.knockbackY,
      });
      return true;
    case 'trap': {
      if (!p.state.grounded) return false;
      const x = ctr.x - facing * 30;
      const y = p.state.y + p.ctx.config.physics.collider.height - TRAP_SIZE.h;
      const lvl = world.level.level;
      const nearSpawn = Math.hypot(x - lvl.spawn.x, y - lvl.spawn.y) < TRAP_FORBIDDEN_RADIUS;
      const f = lvl.finish;
      const nearFinish = x > f.x - TRAP_FORBIDDEN_RADIUS && x < f.x + f.w + TRAP_FORBIDDEN_RADIUS;
      if (nearSpawn || nearFinish) return false;
      world.traps.push({ id: world.nextEntityId++, owner: p.id, x, y, ttl: effect.lifetime, slipDuration: effect.slipDuration });
      return true;
    }
    case 'area_knockback':
      for (const t of world.players) {
        if (t === p || !isTargetable(t)) continue;
        const dx = center(t).x - ctr.x;
        if (Math.hypot(dx, center(t).y - ctr.y) > effect.radius) continue;
        applyHit(world, p, t, knockback((Math.sign(dx) || facing) * effect.knockbackX, effect.knockbackY), 'bomb');
      }
      return true;
    case 'slow': {
      const t = nearestInFront(world, p, effect.range);
      if (t) applyHit(world, p, t, { kind: 'slow', duration: effect.duration, multiplier: effect.speedMultiplier }, 'freeze');
      return true;
    }
    case 'vision':
      for (const t of world.players) {
        if (t !== p && isTargetable(t) && Math.hypot(center(t).x - ctr.x, center(t).y - ctr.y) <= effect.range) {
          applyHit(world, p, t, { kind: 'vision', duration: effect.duration }, 'feathers');
        }
      }
      return true;
    case 'power_flap':
      flap(world, p, effect.knockbackX, effect.knockbackY, false, 'power_flap');
      return true;
    case 'pull': {
      const t = nearestInFront(world, p, effect.range);
      // Pulled back towards the user for a moment, barely able to steer.
      if (t) applyHit(world, p, t, knockback(-facing * effect.pullSpeed, 60, 0.1, effect.duration), 'rope');
      return true;
    }
  }
}

/** Angel feather: a fresh jump press in the air spends the reserved extra jump once the normal ones are used. */
function useReservedAirJump(p: RacePlayer, input: RaceInput): void {
  const s = p.state;
  const c = p.combat;
  const pressed = input.jump && !s.jumpHeld;
  if (!pressed || c.reservedAirJumps === 0 || s.grounded || s.coyoteTimer > 0 || s.airJumpsUsed < p.ctx.stats.airJumps) return;
  const phys = p.ctx.config.physics;
  s.vy = -jumpVelocity(phys.gravity, p.ctx.stats.jumpHeight, 1 / phys.tickRate);
  s.jumpRising = true;
  s.jumpBufferTimer = 0;
  // Mark the press as consumed so stepPlayer does not treat it as another jump edge.
  s.jumpHeld = true;
  c.reservedAirJumps--;
}

/** Resolves an opponent hit. Defensive effects always win over the attack. */
function applyHit(world: RaceWorld, attacker: RacePlayer, target: RacePlayer, effect: HitEffect, source: string): boolean {
  const c = target.combat;
  const blocked = (w: BlockReason) => {
    world.events.push({ type: 'blocked', by: attacker.id, target: target.id, source, with: w });
    return false;
  };
  if (c.bubble > 0) return blocked('bubble');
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
  } else if (effect.kind === 'slow') {
    c.slowed = effect.duration;
    c.slowMultiplier = effect.multiplier;
  } else {
    c.vision = effect.duration;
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
        applyHit(world, owner, target, knockback(Math.sign(pr.vx) * pr.knockbackX, pr.knockbackY), 'egg');
        return false;
      }
    }
    return true;
  });
}

function updateTraps(world: RaceWorld, dt: number): void {
  world.traps = world.traps.filter((trap) => {
    trap.ttl -= dt;
    if (trap.ttl <= 0) return false;
    const box: Rect = { x: trap.x - TRAP_SIZE.w / 2, y: trap.y, w: TRAP_SIZE.w, h: TRAP_SIZE.h };
    const owner = world.players.find((p) => p.id === trap.owner)!;
    for (const victim of world.players) {
      if (victim.id === trap.owner || !isTargetable(victim) || !victim.state.grounded) continue;
      if (overlaps(box, colliderRect(victim.state, victim.ctx))) {
        // Slides on in its running direction, almost without control.
        const dir = Math.sign(victim.state.vx) || victim.state.facing;
        applyHit(world, owner, victim, knockback(dir * Math.max(220, Math.abs(victim.state.vx)), 80, 0.05, trap.slipDuration), 'banana');
        return false;
      }
    }
    return true;
  });
}

function checkRaceEnd(world: RaceWorld, nextTick: number): void {
  const limit = world.startTick! + Math.round(world.config.race.timeLimitSeconds * world.config.physics.tickRate);
  const unfinished = world.players.filter((p) => p.state.status !== 'finished');
  // Ends when everyone finished, nobody who could still finish is connected, or the time limit is hit.
  if (unfinished.length === 0 || unfinished.every((p) => !p.connected) || nextTick >= limit) {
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
