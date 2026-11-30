import { describe, expect, it } from 'vitest';
import { createPlayer, replay, searchRoute, stepPlayer, type InputFrame } from '../src/index.ts';
import { config, ctxFor, testTrack } from './helpers.ts';

const TICK = config.physics.tickRate;

/** Deterministic pseudo-random inputs (LCG) to exercise many code paths. */
function randomInputs(seed: number, count: number): InputFrame[] {
  let s = seed;
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const frames: InputFrame[] = [];
  let current: InputFrame = { left: false, right: true, jump: false };
  for (let i = 0; i < count; i++) {
    if (i % 10 === 0) current = { left: next() < 0.2, right: next() < 0.8, jump: next() < 0.3 };
    frames.push(current);
  }
  return frames;
}

describe('M1 test track', () => {
  it('produces identical states for identical inputs', () => {
    const inputs = randomInputs(42, 30 * TICK);
    const a = replay(ctxFor({}, testTrack), inputs);
    const b = replay(ctxFor({}, testTrack), inputs);
    expect(a).toEqual(b);
    expect(a.progress).toBeGreaterThan(0);
  });

  it('a standard chicken without equipment can finish (no softlock), reproducibly', () => {
    const ctx = ctxFor({}, testTrack);
    const result = searchRoute(ctx, { beamWidth: 48 });
    expect(result.finished, `stuck at checkpoint ${result.bestCheckpoint}, progress ${result.bestProgress}`).toBe(true);
    const replayed = replay(ctx, result.inputs);
    expect(replayed.status).toBe('finished');
    expect(replayed.finishTick).toBe(result.ticks);
    expect(replayed.deaths).toBe(0);
    console.info(`standard chicken: ${(result.ticks / TICK).toFixed(1)} s`);
  });

  it('a speed build finishes faster than the standard chicken', () => {
    const standard = searchRoute(ctxFor({}, testTrack), { beamWidth: 48 });
    const speed = searchRoute(ctxFor({ training: { speed: 4 }, equipped: ['turbo_shoes'] }, testTrack), { beamWidth: 48 });
    expect(speed.finished).toBe(true);
    // Waiting for the lift dominates this short track, so the gain is small.
    expect(speed.ticks).toBeLessThan(standard.ticks * 0.97);
    console.info(`speed build: ${(speed.ticks / TICK).toFixed(1)} s vs ${(standard.ticks / TICK).toFixed(1)} s`);
  });

  it('the high route needs a jump bonus: base chicken cannot reach the first platform', () => {
    const reachesHighRoute = (loadout: Parameters<typeof ctxFor>[0]) => {
      const ctx = ctxFor(loadout, testTrack);
      const p = createPlayer(ctx);
      p.x = 1390;
      p.y = 1000 - config.physics.collider.height;
      for (let t = 0; t < 2 * TICK; t++) {
        stepPlayer(p, { left: false, right: false, jump: true }, ctx, t);
        if (p.grounded && p.y + config.physics.collider.height === 895) return true;
      }
      return false;
    };
    expect(reachesHighRoute({})).toBe(false);
    expect(reachesHighRoute({ equipped: ['mountain_boots'] })).toBe(true);
  });
});
