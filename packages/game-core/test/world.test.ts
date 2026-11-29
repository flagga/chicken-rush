import { describe, expect, it } from 'vitest';
import { addPlayer, createWorld, NO_RACE_INPUT, standings, startCountdown, stepWorld, type RaceInput, type RaceWorld } from '../src/index.ts';
import { config, flatLevel } from './helpers.ts';

const TICK = config.physics.tickRate;
const COUNTDOWN = Math.round(config.race.countdownSeconds * TICK);
const inp = (p: Partial<RaceInput>): RaceInput => ({ ...NO_RACE_INPUT, ...p });

function world(players: Array<{ id: string; x?: number; equipped?: string[]; inventory?: Record<string, number> }>, level = flatLevel()): RaceWorld {
  const w = createWorld(config, level);
  for (const p of players) {
    const rp = addPlayer(w, { id: p.id, name: p.id, loadout: { training: {}, equipped: p.equipped ?? [] }, inventory: p.inventory ?? {} });
    if (p.x !== undefined) rp.state.x = p.x;
  }
  return w;
}

function run(w: RaceWorld, ticks: number, inputs: (id: string, tick: number) => RaceInput = () => NO_RACE_INPUT) {
  for (let i = 0; i < ticks; i++) {
    const map = new Map(w.players.map((p) => [p.id, inputs(p.id, w.tick)]));
    stepWorld(w, map);
  }
}

function startRace(w: RaceWorld) {
  startCountdown(w);
  run(w, COUNTDOWN + 1);
  expect(w.phase).toBe('running');
}

const player = (w: RaceWorld, id: string) => w.players.find((p) => p.id === id)!;

describe('race world', () => {
  it('ignores inputs in the lobby and during the countdown, then starts everyone at once', () => {
    const w = world([{ id: 'a' }, { id: 'b' }]);
    run(w, 30, () => inp({ right: true }));
    const x0 = player(w, 'a').state.x;
    startCountdown(w);
    run(w, COUNTDOWN - 1, () => inp({ right: true }));
    expect(w.phase).toBe('countdown');
    expect(player(w, 'a').state.x).toBe(x0);
    run(w, 30, () => inp({ right: true }));
    expect(w.phase).toBe('running');
    expect(player(w, 'a').state.x).toBeGreaterThan(x0);
    expect(player(w, 'a').state.x).toBe(player(w, 'b').state.x);
  });

  it('wing flap knocks back a chicken in front, then has a cooldown and hit protection', () => {
    const w = world([{ id: 'a', x: 200 }, { id: 'b', x: 250 }]);
    startRace(w);
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    const b = player(w, 'b');
    expect(b.state.vx).toBeGreaterThan(100);
    expect(b.combat.hitsTaken).toBe(1);
    expect(w.events.some((e) => e.type === 'hit' && e.by === 'a' && e.target === 'b')).toBe(true);
    // released and pressed again immediately: on cooldown
    run(w, 1);
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    expect(b.combat.hitsTaken).toBe(1);
  });

  it('a flap hits only the nearest chicken in reach', () => {
    const w = world([{ id: 'a', x: 200 }, { id: 'far', x: 250 }, { id: 'near', x: 230 }]);
    startRace(w);
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    expect(player(w, 'near').combat.hitsTaken).toBe(1);
    expect(player(w, 'far').combat.hitsTaken).toBe(0);
  });

  it('cannot flap backwards', () => {
    const w = world([{ id: 'a', x: 250 }, { id: 'b', x: 200 }]);
    startRace(w);
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    expect(player(w, 'b').combat.hitsTaken).toBe(0);
  });

  it('eggs fly forward and knock back; the helmet absorbs the first hit', () => {
    const w = world([{ id: 'a', x: 200, inventory: { egg: 3 } }, { id: 'b', x: 400 }, { id: 'c', x: 200, equipped: ['eggshell_helmet'] }]);
    player(w, 'c').state.x = 400;
    player(w, 'c').state.y = 600; // out of the line of fire for now
    startRace(w);
    run(w, 1, (id) => inp({ item: id === 'a' ? 'egg' : null }));
    expect(player(w, 'a').inventory.egg).toBe(2);
    run(w, TICK);
    expect(player(w, 'b').combat.hitsTaken).toBe(1);
    expect(w.projectiles).toHaveLength(0);

    const w2 = world([{ id: 'a', x: 200, inventory: { egg: 1 } }, { id: 'c', x: 400, equipped: ['eggshell_helmet'] }]);
    startRace(w2);
    run(w2, 1, (id) => inp({ item: id === 'a' ? 'egg' : null }));
    run(w2, TICK);
    expect(player(w2, 'c').combat.hitsTaken).toBe(0);
    expect(player(w2, 'c').combat.helmetCharges).toBe(0);
    expect(w2.events.some((e) => e.type === 'blocked' && e.with === 'helmet')).toBe(true);
  });

  it('bubble blocks hits; items without inventory or during cooldown are not used', () => {
    const w = world([{ id: 'a', x: 200 }, { id: 'b', x: 250, inventory: { bubble: 1, corn: 2 } }]);
    startRace(w);
    run(w, 1, (id) => inp({ item: id === 'b' ? 'bubble' : null }));
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    expect(player(w, 'b').combat.hitsTaken).toBe(0);
    run(w, 1, (id) => inp({ item: id === 'a' ? 'egg' : null }));
    expect(w.projectiles).toHaveLength(0);
    run(w, 1, (id) => inp({ item: id === 'b' ? 'corn' : null }));
    expect(player(w, 'b').inventory.corn).toBe(2); // still on the 0.75 s item cooldown
  });

  it('nitro makes a chicken faster for its duration, capped relative to the base chicken', () => {
    const w = world([{ id: 'a', inventory: { nitro: 1 } }, { id: 'b' }]);
    startRace(w);
    run(w, 1, (id) => inp({ right: true, item: id === 'a' ? 'nitro' : null }));
    run(w, TICK, () => inp({ right: true }));
    expect(player(w, 'a').state.vx).toBeCloseTo(260 * 1.3);
    expect(player(w, 'b').state.vx).toBeCloseTo(260);
  });

  it('chickens on the shared spawn pass through each other during the start phase', () => {
    const w = world([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    startRace(w);
    run(w, TICK);
    expect(new Set(w.players.map((p) => p.state.x)).size).toBe(1);
  });

  it('chickens cannot block each other permanently', () => {
    const w = world([{ id: 'a', x: 200 }, { id: 'b', x: 400 }]);
    startRace(w);
    run(w, config.race.startGhostSeconds * TICK);
    // a runs right into b, b stands still facing left
    run(w, 4 * TICK, (id) => inp({ right: id === 'a' }));
    expect(player(w, 'a').state.x).toBeGreaterThan(player(w, 'b').state.x + 28);
  });

  it('disconnected chickens freeze, are not targetable and the race keeps running', () => {
    const w = world([{ id: 'a', x: 200 }, { id: 'b', x: 250 }]);
    startRace(w);
    const b = player(w, 'b');
    b.connected = false;
    const pos = { x: b.state.x, y: b.state.y };
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    run(w, TICK, () => inp({ right: true }));
    expect({ x: b.state.x, y: b.state.y }).toEqual(pos);
    expect(b.combat.hitsTaken).toBe(0);
  });

  it('ends at the time limit and ranks non-finishers as DNF by validated progress', () => {
    const w = world([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    startRace(w);
    const limit = config.race.timeLimitSeconds * TICK;
    // b starts running a minute late, c never moves
    run(w, limit + 5, (id) => inp({ right: id === 'a' || (id === 'b' && w.tick > w.startTick! + 60 * TICK) }));
    expect(w.phase).toBe('finished');
    expect(w.endTick).toBe(w.startTick! + limit);
    const s = standings(w);
    expect(s.map((x) => x.status)).toEqual(['finished', 'finished', 'dnf']);
    expect(s[0]!.id).toBe('a');
    expect(s[2]!.id).toBe('c');
  });

  it('is deterministic', () => {
    const play = () => {
      const w = world([{ id: 'a', inventory: { egg: 5 } }, { id: 'b', x: 300 }, { id: 'c', x: 150 }]);
      startRace(w);
      run(w, 10 * TICK, (id, t) => inp({ right: (t + id.charCodeAt(0)) % 7 !== 0, jump: t % 40 < 10, flap: t % 50 === 0, item: t % 90 === 0 ? 'egg' : null }));
      return w.players.map((p) => ({ ...p.state, ...p.combat }));
    };
    expect(play()).toEqual(play());
  });
});
