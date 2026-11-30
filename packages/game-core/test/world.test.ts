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

  it('wing power reaches further, the flap event says how far, power corn removes the cooldown', () => {
    // b's body starts 56 px in front of a's: out of the base reach (48 px), inside it with full wing power (×1.35 ≈ 65 px).
    const reach = (equipped: string[], training: Record<string, number>) => {
      const w = createWorld(config, flatLevel());
      addPlayer(w, { id: 'a', name: 'a', loadout: { training, equipped }, inventory: { corn: 1 } }).state.x = 200;
      addPlayer(w, { id: 'b', name: 'b', loadout: { training: {}, equipped: [] }, inventory: {} }).state.x = 200 + config.physics.collider.width + 56;
      startRace(w);
      run(w, 1, (id) => inp({ flap: id === 'a' }));
      const range = (w.events.find((e) => e.type === 'flap') as { range: number } | undefined)?.range;
      return { w, range, hit: player(w, 'b').combat.hitsTaken };
    };
    const weak = reach([], {});
    expect(weak.range).toBeCloseTo(config.combat.flap.range);
    expect(weak.hit).toBe(0);
    const strong = reach(['sport_tail', 'sport_helmet'], { wings: 10 });
    expect(strong.range).toBeCloseTo(config.combat.flap.range * 1.35);
    expect(strong.hit).toBe(1);
    // Corn: flap again right away although the cooldown would still run.
    const w = strong.w;
    run(w, 1, (id) => inp({ item: id === 'a' ? 'corn' : null }));
    expect(player(w, 'a').combat.flapCooldown).toBe(0);
    w.events = [];
    run(w, 1, (id) => inp({ flap: id === 'a' }));
    expect(w.events.filter((e) => e.type === 'flap')).toHaveLength(1);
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

  describe('special items', () => {
    const at = (w: RaceWorld, id: string) => player(w, id);

    it('angel feather keeps one extra air jump for later', () => {
      const w = world([{ id: 'a', x: 400, inventory: { angel_feather: 2 } }]);
      startRace(w);
      run(w, 1, () => inp({ item: 'angel_feather' }));
      expect(at(w, 'a').combat.reservedAirJumps).toBe(1);
      run(w, TICK, () => inp({ item: 'angel_feather' }));
      expect(at(w, 'a').inventory.angel_feather).toBe(1); // max one reserved: the second is not consumed
      // jump, release, press again in the air
      let minY = Infinity;
      for (let t = 0; t < 2 * TICK; t++) {
        run(w, 1, () => inp({ jump: t < 20 || (t > 26 && t < 50) }));
        minY = Math.min(minY, at(w, 'a').state.y);
      }
      expect(at(w, 'a').combat.reservedAirJumps).toBe(0);
      expect(1000 - 36 - minY).toBeGreaterThan(140);
    });

    it('parachute slows the fall', () => {
      const tower = flatLevel({ spawn: { x: 100, y: 200 }, solids: [{ x: 0, y: 200, w: 300, h: 20 }, { x: 0, y: 1900, w: 20000, h: 100 }] });
      const w = world([{ id: 'a', inventory: { parachute: 1 } }, { id: 'b' }], tower);
      startRace(w);
      run(w, 1, (id) => inp({ right: true, item: id === 'a' ? 'parachute' : null }));
      run(w, TICK, () => inp({ right: true }));
      expect(at(w, 'a').state.vy).toBeLessThanOrEqual(150);
      expect(at(w, 'b').state.vy).toBeGreaterThan(2 * at(w, 'a').state.vy);
    });

    it('a banana behind you makes the first opponent slip, not yourself', () => {
      const w = world([{ id: 'a', x: 600, inventory: { banana: 1 } }, { id: 'b', x: 400 }]);
      startRace(w);
      run(w, 1, (id) => inp({ item: id === 'a' ? 'banana' : null }));
      expect(w.traps).toHaveLength(1);
      expect(w.traps[0]!.x).toBeLessThan(600 + 14);
      run(w, TICK, (id) => inp({ right: id === 'b' }));
      expect(at(w, 'b').combat.hitsTaken).toBe(1);
      expect(at(w, 'a').combat.hitsTaken).toBe(0);
      expect(w.traps).toHaveLength(0);
    });

    it('no banana near the spawn', () => {
      const w = world([{ id: 'a', inventory: { banana: 1 } }]);
      startRace(w);
      run(w, 1, () => inp({ item: 'banana' }));
      expect(w.traps).toHaveLength(0);
      expect(at(w, 'a').inventory.banana).toBe(1);
    });

    it('cluck bomb knocks back everyone around, away from the user', () => {
      const w = world([{ id: 'a', x: 500, inventory: { cluck_bomb: 1 } }, { id: 'left', x: 440 }, { id: 'right', x: 560 }, { id: 'far', x: 900 }]);
      startRace(w);
      run(w, 1, (id) => inp({ item: id === 'a' ? 'cluck_bomb' : null }));
      expect(at(w, 'left').state.vx).toBeLessThan(0);
      expect(at(w, 'right').state.vx).toBeGreaterThan(0);
      expect(at(w, 'far').combat.hitsTaken).toBe(0);
    });

    it('freeze slows the nearest chicken in front', () => {
      const w = world([{ id: 'a', x: 400, inventory: { freeze: 1 } }, { id: 'near', x: 550 }, { id: 'far', x: 650 }, { id: 'behind', x: 300 }]);
      startRace(w);
      run(w, 1, (id) => inp({ item: id === 'a' ? 'freeze' : null }));
      run(w, TICK, (id) => inp({ right: id !== 'a' }));
      expect(at(w, 'near').state.vx).toBeCloseTo(260 * 0.7);
      expect(at(w, 'far').state.vx).toBeCloseTo(260);
      expect(at(w, 'behind').combat.hitsTaken).toBe(0);
    });

    it('feather storm hits the vision of chickens in range', () => {
      const w = world([{ id: 'a', x: 400, inventory: { feather_storm: 1 } }, { id: 'b', x: 700 }, { id: 'c', x: 1200 }]);
      startRace(w);
      run(w, 1, (id) => inp({ item: id === 'a' ? 'feather_storm' : null }));
      expect(at(w, 'b').combat.vision).toBeGreaterThan(1);
      expect(at(w, 'c').combat.vision).toBe(0);
    });

    it('power flap hits harder and ignores the flap cooldown', () => {
      const w = world([{ id: 'a', x: 400, inventory: { power_flap: 1 } }, { id: 'b', x: 440 }]);
      startRace(w);
      run(w, 1, (id) => inp({ flap: id === 'a' }));
      const normal = at(w, 'b').state.vx;
      expect(normal).toBeGreaterThan(200);
      run(w, TICK + 5); // protection over, flap still on cooldown
      at(w, 'b').state.x = 440;
      run(w, 1, (id) => inp({ item: id === 'a' ? 'power_flap' : null }));
      expect(at(w, 'b').state.vx).toBeGreaterThan(normal * 1.6);
    });

    it('rubber rope pulls the next chicken in front back towards you', () => {
      const w = world([{ id: 'a', x: 400, inventory: { rubber_rope: 1 } }, { id: 'b', x: 800 }]);
      startRace(w);
      run(w, 1, (id) => inp({ item: id === 'a' ? 'rubber_rope' : null }));
      const x0 = at(w, 'b').state.x;
      run(w, 10, (id) => inp({ right: id === 'b' }));
      expect(at(w, 'b').state.x).toBeLessThan(x0);
    });

    it('effects end with a respawn, used items stay used', () => {
      const w = world([{ id: 'a', x: 400, inventory: { nitro: 1 } }]);
      startRace(w);
      run(w, 1, () => inp({ item: 'nitro' }));
      at(w, 'a').state.y = 5000; // falls out of the world
      run(w, TICK);
      expect(at(w, 'a').state.deaths).toBe(1);
      expect(at(w, 'a').combat.nitro).toBe(0);
      expect(at(w, 'a').combat.protection).toBeGreaterThan(0);
      expect(at(w, 'a').inventory.nitro).toBe(0);
    });
  });
});
