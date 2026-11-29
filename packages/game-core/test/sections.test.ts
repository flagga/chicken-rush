import { readFileSync } from 'node:fs';
import { parseLevel } from '@chicken-rush/protocol';
import { describe, expect, it } from 'vitest';
import { compileLevel, createPlayer, replay, searchRoute, stepPlayer } from '../src/index.ts';
import { config, ctxFor } from './helpers.ts';

const load = (id: string) => compileLevel(parseLevel(JSON.parse(readFileSync(new URL(`../../../levels/${id}.json`, import.meta.url), 'utf8'))));
const stall = load('stall');
const TICK = config.physics.tickRate;
const F = 32 * 32;

describe.each(['buero', 'stall', 'aquarium', 'track'])('%s', (id) => {
  it('a standard chicken without equipment can finish, reproducibly and without dying', () => {
    const ctx = ctxFor({}, load(id));
    const result = searchRoute(ctx, { beamWidth: 64 });
    expect(result.finished, `stuck at checkpoint ${result.bestCheckpoint}, progress ${result.bestProgress}`).toBe(true);
    const replayed = replay(ctx, result.inputs);
    expect(replayed.status).toBe('finished');
    expect(replayed.deaths).toBe(0);
  }, 180_000);
});

describe('stall section', () => {
  it('the upper route at the fork needs a jump build (≈ +31 %) or the rocket tail', () => {
    // Standing below the first upper plank (tile 77, 4 tiles up): can the chicken land on it?
    const reaches = (loadout: Parameters<typeof ctxFor>[0]) => {
      const ctx = ctxFor(loadout, stall);
      const p = createPlayer(ctx);
      p.x = 78 * 32;
      p.y = F - config.physics.collider.height;
      for (let t = 0; t < 2 * TICK; t++) {
        // Settle on the floor, jump, release near the apex and press again (the rocket tail's air jump).
        const jump = (t >= 3 && t < 25) || t > 27;
        stepPlayer(p, { left: false, right: false, jump, sprint: false }, ctx, t);
        if (p.grounded && p.y + config.physics.collider.height === F - 4 * 32) return true;
      }
      return false;
    };
    expect(reaches({})).toBe(false);
    expect(reaches({ equipped: ['mountain_boots'] })).toBe(false);
    expect(reaches({ equipped: ['rocket_tail'] })).toBe(true);
    expect(reaches({ equipped: ['mountain_boots'], training: { jump: 6 } })).toBe(true);
  });
});
