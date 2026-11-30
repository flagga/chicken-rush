import { describe, expect, it } from 'vitest';
import { computeEffectiveStats, createPlayer, LoadoutError, NO_INPUT, stepPlayer, type InputFrame, type PlayerState, type SimContext } from '../src/index.ts';
import { config, ctxFor, flatLevel } from './helpers.ts';

const TICK = config.physics.tickRate;
const input = (partial: Partial<InputFrame>): InputFrame => ({ ...NO_INPUT, ...partial });

function run(ctx: SimContext, frames: number, inp: InputFrame | ((tick: number, p: PlayerState) => InputFrame), p = createPlayer(ctx), start = 0) {
  for (let t = start; t < start + frames; t++) stepPlayer(p, typeof inp === 'function' ? inp(t, p) : inp, ctx, t);
  return p;
}

/** Lets the chicken settle on the floor first, as spawn places it in the air for one tick. */
function grounded(ctx: SimContext) {
  return run(ctx, 5, NO_INPUT);
}

function apex(ctx: SimContext): number {
  const p = grounded(ctx);
  const floorY = p.y;
  let minY = p.y;
  for (let t = 5; t < 5 + 2 * TICK; t++) {
    stepPlayer(p, input({ jump: true }), ctx, t);
    minY = Math.min(minY, p.y);
  }
  return floorY - minY;
}

describe('stats', () => {
  it('caps permanent bonuses per attribute (speed +20 %, jump +35 %) but reports the raw value', () => {
    const s = computeEffectiveStats(config, { training: { speed: 10, jump: 10 }, equipped: ['turbo_shoes', 'lucky_glasses'] });
    expect(s.bonuses.speed).toEqual({ training: 0.3, equipment: 0.1, raw: 0.4, effective: 0.2 });
    expect(s.speed).toBeCloseTo(260 * 1.2);
    expect(s.bonuses.jump.effective).toBeCloseTo(0.35);
  });

  it('has exactly three attributes with ten levels each', () => {
    expect(config.attributes.list.map((a) => a.id)).toEqual(['speed', 'jump', 'wings']);
    expect(config.training.levelPrices).toHaveLength(10);
  });

  it('rejects two items in one slot and invalid training levels', () => {
    expect(() => computeEffectiveStats(config, { training: {}, equipped: ['turbo_shoes', 'bunny_slippers'] })).toThrow(LoadoutError);
    expect(() => computeEffectiveStats(config, { training: { speed: 11 }, equipped: [] })).toThrow(LoadoutError);
    expect(() => computeEffectiveStats(config, { training: {}, equipped: ['nitro'] })).toThrow(LoadoutError);
  });
});

describe('movement physics', () => {
  it('jumps to the configured apex height, proportional to the jump bonus', () => {
    expect(apex(ctxFor())).toBeCloseTo(100, 0);
    expect(apex(ctxFor({ training: { jump: 4 }, equipped: ['mountain_boots'] }))).toBeCloseTo(127, 0);
  });

  it('falls faster than it rises (less floaty)', () => {
    const ctx = ctxFor();
    const p = grounded(ctx);
    let t = 5;
    let rise = 0;
    let fall = 0;
    stepPlayer(p, input({ jump: true }), ctx, t++);
    while (!p.grounded && t < 5 + 2 * TICK) {
      if (p.vy < 0) rise++;
      else fall++;
      stepPlayer(p, input({ jump: true }), ctx, t++);
    }
    expect(fall).toBeLessThan(rise);
  });

  it('releasing jump early gives a lower jump', () => {
    const ctx = ctxFor();
    const p = grounded(ctx);
    const floorY = p.y;
    let minY = p.y;
    for (let t = 5; t < 5 + TICK; t++) {
      stepPlayer(p, input({ jump: t < 9 }), ctx, t);
      minY = Math.min(minY, p.y);
    }
    expect(floorY - minY).toBeLessThan(60);
  });

  it('speed raises the top running speed', () => {
    const base = run(ctxFor(), 2 * TICK, input({ right: true }));
    const fast = run(ctxFor({ training: { speed: 5 } }), 2 * TICK, input({ right: true }));
    expect(base.vx).toBeCloseTo(260);
    expect(fast.vx).toBeCloseTo(260 * 1.15);
  });

  it('reaches top speed in about 0.1 s and stops faster than it starts', () => {
    const ctx = ctxFor();
    const p = grounded(ctx);
    let t = 5;
    let startTicks = 0;
    while (p.vx < ctx.stats.speed) {
      stepPlayer(p, input({ right: true }), ctx, t++);
      startTicks++;
    }
    let stopTicks = 0;
    while (p.vx > 0) {
      stepPlayer(p, NO_INPUT, ctx, t++);
      stopTicks++;
    }
    expect(startTicks).toBeLessThanOrEqual(8);
    expect(stopTicks).toBeLessThan(startTicks);
  });

  it('round hazards hit with their circle, not with the empty corners of their box', () => {
    // A 64 px saw whose box corner overlaps the chicken's head by 1 px (the comic wrecking ball case).
    const saw = (x: number, dy: number) => flatLevel({ hazards: [{ id: 'saw', kind: 'saw', x, y: 1000 - 36 - 64 + dy, w: 64, h: 64 }] });
    expect(run(ctxFor({}, saw(100 + 14 - 1, 1)), 5, NO_INPUT).status).toBe('alive');
    expect(run(ctxFor({}, saw(100 - 32, 20)), 5, NO_INPUT).status).toBe('dead');
  });

  it('suction shoes: no sliding on ice and ice becomes a booster', () => {
    const ice = flatLevel({ solids: [{ x: 0, y: 1000, w: 20000, h: 200, surface: 'ice' }] });
    const plain = run(ctxFor({}, ice), 2 * TICK, input({ right: true }));
    const grip = run(ctxFor({ equipped: ['suction_shoes'] }, ice), 2 * TICK, input({ right: true }));
    expect(grip.vx).toBeCloseTo(260 * config.physics.iceGripSpeedMultiplier);
    expect(plain.vx).toBeCloseTo(260);
  });

  it('wing power (Flügelstärke) is a flap multiplier from training and equipment', () => {
    expect(ctxFor().stats.wingPower).toBeCloseTo(1);
    expect(ctxFor({ equipped: ['sport_tail'], training: { wings: 2 } }).stats.wingPower).toBeCloseTo(1.26);
    expect(ctxFor({ equipped: ['sport_tail', 'sport_helmet'], training: { wings: 10 } }).stats.wingPower).toBeCloseTo(1.35);
  });

  it('ice is slippery, magnet claws give normal grip', () => {
    const iceLevel = flatLevel({ solids: [{ x: 0, y: 1000, w: 20000, h: 200, surface: 'ice' }] });
    const brake = (ctx: SimContext) => {
      const p = run(ctx, 3 * TICK, input({ right: true }));
      const x0 = p.x;
      run(ctx, 3 * TICK, NO_INPUT, p, 3 * TICK);
      expect(p.vx).toBe(0);
      return p.x - x0;
    };
    const slip = brake(ctxFor({}, iceLevel));
    expect(slip).toBeGreaterThan(60);
    expect(brake(ctxFor({ equipped: ['suction_shoes'] }, iceLevel))).toBeLessThan(slip / 5);
  });

  it('glide wings slow the fall while jump is held', () => {
    const fallSpeed = (ctx: SimContext) => {
      const p = grounded(ctx);
      for (let t = 5; t < 5 + TICK; t++) stepPlayer(p, input({ jump: true, right: true }), ctx, t);
      return p.vy;
    };
    const tower = flatLevel({ spawn: { x: 100, y: 200 }, solids: [{ x: 0, y: 200, w: 300, h: 20 }, { x: 0, y: 1900, w: 20000, h: 100 }] });
    expect(fallSpeed(ctxFor({ equipped: ['fan_tail'] }, tower))).toBeLessThanOrEqual(config.physics.glideFallSpeed);
    expect(fallSpeed(ctxFor({}, tower))).toBeGreaterThan(config.physics.glideFallSpeed * 2);
  });

  it('double jump only with the cape', () => {
    const peak = (ctx: SimContext) => {
      const p = grounded(ctx);
      let minY = p.y;
      for (let t = 5; t < 5 + 2 * TICK; t++) {
        // press, release, press again near the apex
        stepPlayer(p, input({ jump: t < 25 || (t > 30 && t < 60) }), ctx, t);
        minY = Math.min(minY, p.y);
      }
      return minY;
    };
    expect(peak(ctxFor({ equipped: ['rocket_tail'] }))).toBeLessThan(peak(ctxFor()) - 50);
  });

  it('coyote time allows a jump shortly after walking off a ledge', () => {
    const ledge = flatLevel({ solids: [{ x: 0, y: 1000, w: 300, h: 200 }], bounds: { width: 2000, height: 3000 } });
    const ctx = ctxFor({}, ledge);
    const p = run(ctx, 3 * TICK, (_t, s) => input({ right: s.x < 250 }));
    // walk off: find the first airborne tick, then jump 3 ticks later
    const q = createPlayer(ctx);
    let t = 0;
    while (q.grounded || t < 5) stepPlayer(q, input({ right: true }), ctx, t++);
    stepPlayer(q, input({ right: true }), ctx, t++);
    stepPlayer(q, input({ right: true }), ctx, t++);
    stepPlayer(q, input({ right: true, jump: true }), ctx, t++);
    expect(q.vy).toBeLessThan(-400);
    expect(p.grounded).toBe(true);
  });

  it('jumps through one-way platforms from below and lands on them', () => {
    const level = flatLevel({ solids: [{ x: 0, y: 1000, w: 20000, h: 200 }, { x: 50, y: 930, w: 200, h: 16, oneWay: true }] });
    const ctx = ctxFor({}, level);
    const p = run(ctx, 2 * TICK, input({ jump: true }));
    expect(p.grounded).toBe(true);
    expect(p.y + config.physics.collider.height).toBe(930);
  });

  it('conveyors move a standing chicken, moving platforms carry it', () => {
    const belt = flatLevel({ solids: [{ x: 0, y: 1000, w: 20000, h: 200, surface: 'conveyor', conveyorSpeed: 100 }] });
    const p = run(ctxFor({}, belt), TICK + 5, NO_INPUT);
    expect(p.x).toBeGreaterThan(100 - 14 + 90);

    const lift = flatLevel({
      solids: [],
      movingPlatforms: [{ id: 'lift', x: 50, y: 1000, w: 200, h: 16, motion: { path: [{ x: 0, y: 0 }, { x: 0, y: -300 }], period: 4 } }],
    });
    const q = run(ctxFor({}, lift), TICK, NO_INPUT);
    expect(q.grounded).toBe(true);
    expect(q.groundPlatform).toBe('lift');
    expect(q.y + 36).toBeLessThan(1000 - 100);
  });

  it('a chicken pushed against a wall by a conveyor can still run away from it', () => {
    // Belt pushes left at 90 px/s into a crate at x 0–64; acceleration per tick (≈ 43 px/s) is less than the belt.
    const belt = flatLevel({ solids: [{ x: 0, y: 1000, w: 20000, h: 200, surface: 'conveyor', conveyorSpeed: -90 }, { x: 0, y: 936, w: 64, h: 64 }] });
    const ctx = ctxFor({}, belt);
    const p = run(ctx, TICK, NO_INPUT);
    expect(p.x).toBe(64);
    for (let t = 0; t < TICK; t++) stepPlayer(p, input({ right: true }), ctx, TICK + t);
    expect(p.x).toBeGreaterThan(64 + 100);
  });
});

describe('course rules', () => {
  const course = (finishAfterCheckpoint: boolean) =>
    flatLevel({
      bounds: { width: 3000, height: 1200 },
      solids: [{ x: 0, y: 1000, w: 600, h: 200 }, { x: 700, y: 1000, w: 2300, h: 200 }],
      hazards: [{ id: 'spikes', x: 1500, y: 984, w: 40, h: 16 }],
      checkpoints: [{ id: 'cp1', order: 1, x: finishAfterCheckpoint ? 1000 : 2900, y: 800, w: 20, h: 200, spawn: { x: 1100, y: 1000 } }],
      finish: { x: 2000, y: 900, w: 40, h: 100 },
      progressPath: [{ x: 0, y: 982 }, { x: 3000, y: 982 }],
    });

  it('falling into a gap respawns at the start without extra time penalty', () => {
    const ctx = ctxFor({}, course(true));
    const p = run(ctx, 5 * TICK, (_t, s) => input({ right: s.deaths === 0 }));
    expect(p.deaths).toBe(1);
    expect(p.status).toBe('alive');
    expect(p.x).toBeLessThan(600);
  });

  it('hazards respawn at the last checkpoint', () => {
    const ctx = ctxFor({}, course(true));
    // jump the gap, then run into the spikes
    const p = run(ctx, 8 * TICK, (_t, s) => input({ right: true, jump: s.x > 540 && s.x < 600 }));
    expect(p.checkpoint).toBe(1);
    expect(p.deaths).toBeGreaterThanOrEqual(1);
    expect(p.x).toBeGreaterThanOrEqual(1000);
  });

  it('the finish only counts after all checkpoints', () => {
    const jumpGapAndSpikes = (_t: number, s: PlayerState) => input({ right: true, jump: (s.x > 540 && s.x < 600) || (s.x > 1430 && s.x < 1480) });
    const ok = run(ctxFor({}, course(true)), 12 * TICK, jumpGapAndSpikes);
    expect(ok.status).toBe('finished');
    expect(ok.finishTick).toBeGreaterThan(0);
    const skipped = run(ctxFor({}, course(false)), 12 * TICK, jumpGapAndSpikes);
    expect(skipped.status).toBe('alive');
  });
});

describe('trampoline', () => {
  /** Drops the chicken from 3 tiles above onto a trampoline (top at y=968) and measures how high it is thrown. */
  function bounceApex(zone?: { gravityScale: number; fallSpeedScale: number }, holdJump = false) {
    const level = flatLevel({
      solids: [{ x: 0, y: 1000, w: 20000, h: 200 }, { x: 96, y: 968, w: 64, h: 32, bounce: 256 }],
      ...(zone ? { zones: [{ id: 'water', x: 0, y: 0, w: 20000, h: 2000, ...zone }] } : {}),
    });
    const ctx = ctxFor({}, level);
    const p = createPlayer(ctx);
    const h = config.physics.collider.height;
    p.x = 110;
    p.y = 968 - h - 96;
    let thrown = false;
    let minY = Infinity;
    for (let t = 0; t < 3 * TICK; t++) {
      stepPlayer(p, input({ jump: holdJump }), ctx, t);
      if (p.vy < -400) thrown = true;
      if (thrown) minY = Math.min(minY, p.y + h);
      if (thrown && p.grounded) break;
    }
    return { thrown, apex: 968 - minY };
  }

  it('throws a chicken that lands on it to the set height', () => {
    const r = bounceApex();
    expect(r.thrown).toBe(true);
    expect(r.apex).toBeGreaterThan(250);
    expect(r.apex).toBeLessThan(262);
  });

  it('reaches the same height underwater (zone gravity) and is not shortened by holding or buffering jump', () => {
    expect(bounceApex({ gravityScale: 0.6, fallSpeedScale: 0.5 }).apex).toBeCloseTo(bounceApex().apex, -1);
    expect(bounceApex(undefined, true).apex).toBeCloseTo(bounceApex().apex, -1);
  });
});
