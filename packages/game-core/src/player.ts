import type { GameConfig, Solid } from '@chicken-rush/protocol';
import { approach, movedRect, overlaps, type Rect } from './geometry.ts';
import { projectProgress, type CompiledLevel } from './level-runtime.ts';
import type { EffectiveStats } from './stats.ts';

/** Button state sampled once per fixed tick. Edges (jump press) are derived inside the simulation. */
export interface InputFrame {
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
}

export const NO_INPUT: InputFrame = Object.freeze({ left: false, right: false, jump: false, sprint: false });

export type PlayerStatus = 'alive' | 'dead' | 'finished';
export type AnimationState = 'idle' | 'run' | 'jump' | 'fall';

/** Flat, JSON-serialisable state so it can be cloned with a spread and sent over the network later. */
export interface PlayerState {
  /** Top-left corner of the collider. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** Moving platform id the chicken stands on, null for static ground. */
  groundPlatform: string | null;
  groundSurface: Solid['surface'] | null;
  groundConveyorSpeed: number;
  stamina: number;
  exhausted: boolean;
  sprinting: boolean;
  timeSinceSprint: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeld: boolean;
  jumpRising: boolean;
  airJumpsUsed: number;
  gliding: boolean;
  /** Order of the last checkpoint reached, 0 = none yet. */
  checkpoint: number;
  progress: number;
  status: PlayerStatus;
  respawnTimer: number;
  finishTick: number | null;
  deaths: number;
}

/** Temporary per-tick effects from the race layer (knockback, items). Defaults leave physics unchanged. */
export interface PlayerModifiers {
  /** Multiplies the target running speed (nitro, freeze). */
  speedMultiplier: number;
  /** Multiplies acceleration/braking, e.g. low during knockback so the push is not cancelled instantly. */
  controlMultiplier: number;
  /** Optional fall speed limit (parachute). */
  maxFallSpeed: number | null;
}

export const NO_MODIFIERS: PlayerModifiers = Object.freeze({ speedMultiplier: 1, controlMultiplier: 1, maxFallSpeed: null });

export interface SimContext {
  config: GameConfig;
  level: CompiledLevel;
  stats: EffectiveStats;
}

// Tolerance for "was above the platform last tick" so float drift never drops a standing chicken through.
const LANDING_EPSILON = 0.5;

export function createPlayer(ctx: SimContext): PlayerState {
  const p: PlayerState = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    groundPlatform: null,
    groundSurface: null,
    groundConveyorSpeed: 0,
    stamina: ctx.stats.stamina,
    exhausted: false,
    sprinting: false,
    timeSinceSprint: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    jumpHeld: false,
    jumpRising: false,
    airJumpsUsed: 0,
    gliding: false,
    checkpoint: 0,
    progress: ctx.level.spawnProgress,
    status: 'alive',
    respawnTimer: 0,
    finishTick: null,
    deaths: 0,
  };
  placeAtSpawn(p, ctx, ctx.level.level.spawn);
  return p;
}

export function clonePlayer(p: PlayerState): PlayerState {
  return { ...p };
}

export function colliderRect(p: PlayerState, ctx: SimContext): Rect {
  return { x: p.x, y: p.y, w: ctx.config.physics.collider.width, h: ctx.config.physics.collider.height };
}

/** Initial jump velocity for a target apex height. The half-step term compensates semi-implicit Euler so the apex matches. */
export function jumpVelocity(gravity: number, height: number, dt: number): number {
  return Math.sqrt(2 * gravity * height) + (gravity * dt) / 2;
}

/** Advances one fixed tick. `tick` is the index of the tick being simulated (time before the step = tick * dt). */
export function stepPlayer(p: PlayerState, input: InputFrame, ctx: SimContext, tick: number, mods: PlayerModifiers = NO_MODIFIERS): void {
  const phys = ctx.config.physics;
  const stats = ctx.stats;
  const level = ctx.level.level;
  const dt = 1 / phys.tickRate;
  const t0 = tick * dt;
  const t1 = t0 + dt;
  const w = phys.collider.width;
  const h = phys.collider.height;

  if (p.status === 'finished') return;
  if (p.status === 'dead') {
    p.jumpHeld = input.jump;
    p.respawnTimer -= dt;
    if (p.respawnTimer <= 0) respawn(p, ctx);
    return;
  }

  // --- input edges and timers
  const jumpPressed = input.jump && !p.jumpHeld;
  p.jumpHeld = input.jump;
  p.jumpBufferTimer = jumpPressed ? phys.jumpBuffer : Math.max(0, p.jumpBufferTimer - dt);
  p.coyoteTimer = p.grounded ? phys.coyoteTime : Math.max(0, p.coyoteTimer - dt);

  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

  // --- stamina and sprint; an exhausted chicken can still walk normally
  if (p.exhausted && p.stamina >= stats.stamina * phys.sprintRestartFraction) p.exhausted = false;
  p.sprinting = input.sprint && dir !== 0 && !p.exhausted && p.stamina > 0;
  if (p.sprinting) {
    p.stamina = Math.max(0, p.stamina - phys.sprintStaminaCostPerSecond * dt);
    p.timeSinceSprint = 0;
    if (p.stamina === 0) p.exhausted = true;
  } else {
    p.timeSinceSprint += dt;
    if (p.timeSinceSprint >= phys.staminaRegenDelay) p.stamina = Math.min(stats.stamina, p.stamina + stats.stamina * phys.staminaRegenFraction * dt);
  }

  // --- horizontal control: speed is the limit; fixed snappy acceleration, slippery ice unless ice grip
  const targetVx = dir * stats.speed * mods.speedMultiplier * (p.sprinting ? phys.sprintMultiplier : 1);
  // Braking (stop, turn, slow down from a sprint) is stronger than speeding up, which makes turns feel tight.
  const braking = Math.abs(targetVx) < Math.abs(p.vx) || (p.vx !== 0 && Math.sign(targetVx) !== Math.sign(p.vx));
  let control: number;
  if (!p.grounded) control = phys.airAcceleration;
  else if (p.groundSurface === 'ice' && !stats.iceGrip) control = phys.iceAcceleration;
  else control = braking ? phys.groundDeceleration : phys.groundAcceleration;
  p.vx = approach(p.vx, targetVx, control * mods.controlMultiplier * dt);

  // --- jumping (ground jump uses buffer + coyote time, air jumps only on a fresh press)
  const canGroundJump = p.grounded || p.coyoteTimer > 0;
  if (p.jumpBufferTimer > 0 && canGroundJump) {
    startJump(p, phys.gravity, stats.jumpHeight, dt);
  } else if (jumpPressed && !canGroundJump && p.airJumpsUsed < stats.airJumps) {
    startJump(p, phys.gravity, stats.jumpHeight, dt);
    p.airJumpsUsed++;
  }
  if (p.jumpRising && (!input.jump || p.vy >= 0)) {
    if (!input.jump && p.vy < 0) p.vy *= phys.jumpCutMultiplier;
    p.jumpRising = false;
  }

  // --- gravity: stronger while falling (less floaty); zones scale it, e.g. aquarium / space
  const zone = zoneAt(ctx, p.x + w / 2, p.y + h / 2);
  const falling = p.vy > 0;
  p.gliding = falling && stats.glide && input.jump && !p.grounded;
  const gravity = phys.gravity * (falling ? phys.fallGravityMultiplier : 1) * zone.gravityScale;
  const maxFall = Math.min(p.gliding ? phys.glideFallSpeed : phys.maxFallSpeed, mods.maxFallSpeed ?? Infinity) * zone.fallSpeedScale;
  p.vy = Math.min(p.vy + gravity * dt, maxFall);

  // --- displacement: own velocity + conveyor + moving platform carry
  let dx = p.vx * dt;
  let dy = p.vy * dt;
  if (p.grounded && p.groundSurface === 'conveyor') dx += p.groundConveyorSpeed * dt;
  if (p.grounded && p.groundPlatform) {
    const mp = level.movingPlatforms.find((m) => m.id === p.groundPlatform);
    if (mp) {
      const a = movedRect(mp, mp.motion, t0);
      const b = movedRect(mp, mp.motion, t1);
      dx += b.x - a.x;
      dy += b.y - a.y;
    }
  }

  // --- X axis against full solids
  moveHorizontal(p, dx, ctx);

  // --- Y axis
  const prevBottom = p.y + h;
  p.y += dy;
  p.grounded = false;
  p.groundPlatform = null;
  p.groundSurface = null;
  p.groundConveyorSpeed = 0;

  for (const s of ctx.level.fullSolids) {
    if (!overlaps(colliderRect(p, ctx), s)) continue;
    if (dy > 0) {
      p.y = s.y - h;
      land(p, s.surface, s.conveyorSpeed, null);
    } else if (dy < 0) {
      p.y = s.y + s.h;
      p.vy = 0;
      p.jumpRising = false;
    }
  }
  if (p.vy >= 0) {
    for (const s of ctx.level.oneWaySolids) {
      if (prevBottom <= s.y + LANDING_EPSILON && overlaps(colliderRect(p, ctx), s)) {
        p.y = s.y - h;
        land(p, s.surface, s.conveyorSpeed, null);
      }
    }
    for (const mp of level.movingPlatforms) {
      const before = movedRect(mp, mp.motion, t0);
      const now = movedRect(mp, mp.motion, t1);
      if (prevBottom <= Math.max(before.y, now.y) + LANDING_EPSILON && overlaps(colliderRect(p, ctx), now)) {
        p.y = now.y - h;
        land(p, 'normal', 0, mp.id);
      }
    }
  }

  // --- deaths: falling out of the world or touching a hazard
  if (p.y > level.bounds.height) return die(p, ctx);
  const body = colliderRect(p, ctx);
  for (const hz of level.hazards) {
    if (overlaps(body, movedRect(hz, hz.motion, t1))) return die(p, ctx);
  }

  // --- checkpoints must be crossed in order; finish only counts after the last one
  const next = level.checkpoints[p.checkpoint];
  if (next && overlaps(body, next)) p.checkpoint++;
  if (p.checkpoint === level.checkpoints.length && overlaps(body, level.finish)) {
    p.status = 'finished';
    p.finishTick = tick + 1;
    p.vx = 0;
    p.progress = ctx.level.pathLength;
    return;
  }

  p.progress = projectProgress(ctx.level, { x: p.x + w / 2, y: p.y + h / 2 }, p.progress);
}

/** Moves along x and stops at walls and world bounds. Also used for pushes between chickens. */
export function moveHorizontal(p: PlayerState, dx: number, ctx: SimContext): void {
  const w = ctx.config.physics.collider.width;
  p.x += dx;
  for (const s of ctx.level.fullSolids) {
    if (!overlaps(colliderRect(p, ctx), s)) continue;
    if (dx > 0) p.x = s.x - w;
    else if (dx < 0) p.x = s.x + s.w;
    // Only stop the chicken's own run if it points into the wall: a conveyor or push driving it into the wall must
    // not cancel running away from it, or it sticks there (acceleration per tick < conveyor speed).
    if (Math.sign(p.vx) === Math.sign(dx)) p.vx = 0;
  }
  p.x = Math.max(0, Math.min(ctx.level.level.bounds.width - w, p.x));
}

export function animationState(p: PlayerState): AnimationState {
  if (p.status !== 'alive') return 'fall';
  if (!p.grounded) return p.vy < 0 ? 'jump' : 'fall';
  return Math.abs(p.vx) > 5 ? 'run' : 'idle';
}

function startJump(p: PlayerState, gravity: number, height: number, dt: number): void {
  p.vy = -jumpVelocity(gravity, height, dt);
  p.grounded = false;
  p.groundPlatform = null;
  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.jumpRising = true;
}

function land(p: PlayerState, surface: Solid['surface'], conveyorSpeed: number, platform: string | null): void {
  p.vy = 0;
  p.grounded = true;
  p.groundSurface = surface;
  p.groundConveyorSpeed = surface === 'conveyor' ? conveyorSpeed : 0;
  p.groundPlatform = platform;
  p.airJumpsUsed = 0;
  p.jumpRising = false;
}

function die(p: PlayerState, ctx: SimContext): void {
  p.status = 'dead';
  p.respawnTimer = ctx.config.physics.respawnDelay;
  p.deaths++;
  p.vx = 0;
  p.vy = 0;
  p.sprinting = false;
}

function respawn(p: PlayerState, ctx: SimContext): void {
  const cps = ctx.level.level.checkpoints;
  const cp = p.checkpoint > 0 ? cps[p.checkpoint - 1] : undefined;
  placeAtSpawn(p, ctx, cp ? cp.spawn : ctx.level.level.spawn);
  p.progress = cp ? ctx.level.checkpointProgress[p.checkpoint - 1]! : ctx.level.spawnProgress;
  p.status = 'alive';
  p.respawnTimer = 0;
  if (ctx.config.physics.refillStaminaOnRespawn) {
    p.stamina = ctx.stats.stamina;
    p.exhausted = false;
  }
}

/** Spawn points mark the feet: horizontally centred, bottom edge on the point. */
function placeAtSpawn(p: PlayerState, ctx: SimContext, spawn: { x: number; y: number }): void {
  const { width, height } = ctx.config.physics.collider;
  p.x = spawn.x - width / 2;
  p.y = spawn.y - height;
  p.vx = 0;
  p.vy = 0;
  p.grounded = false;
  p.groundPlatform = null;
  p.groundSurface = null;
  p.groundConveyorSpeed = 0;
  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.jumpRising = false;
  p.airJumpsUsed = 0;
  p.timeSinceSprint = 0;
  p.sprinting = false;
  p.gliding = false;
}

const NO_ZONE = { gravityScale: 1, fallSpeedScale: 1 };

function zoneAt(ctx: SimContext, x: number, y: number): { gravityScale: number; fallSpeedScale: number } {
  for (const z of ctx.level.level.zones) {
    if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return z;
  }
  return NO_ZONE;
}
