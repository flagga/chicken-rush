import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@colyseus/sdk';
import type { ResultsMessage, SnapshotMessage } from '@chicken-rush/game-core';
import { MSG, type RaceSetup } from '@chicken-rush/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameConfig } from '../src/config.ts';
import { createGameServer } from '../src/server.ts';
import { signTicket } from '../src/tickets.ts';

const SECRET = 'service-secret';
let server: ReturnType<typeof createGameServer>;
let base: string;
let fake: Server;
const delivered: Array<{ url: string; auth: string; body: { standings: Array<{ id: string; status: string }> } }> = [];

beforeAll(async () => {
  fake = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      delivered.push({ url: req.url ?? '', auth: String(req.headers.authorization), body: JSON.parse(body) });
      res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r));
  const loaded = loadGameConfig();
  loaded.config.race.introSeconds = 0; // keep the test short
  loaded.config.race.abandonGraceSeconds = 0;
  server = createGameServer({ loaded, ticketSecret: SECRET, apiInternalUrl: `http://127.0.0.1:${(fake.address() as AddressInfo).port}/api/internal` });
  await server.gameServer.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.reporter.stop();
  await server.gameServer.gracefullyShutdown(false);
  fake.close();
});

const appearance = { chickenName: 'Cluck', color: 'gold', hair: 'comb', equipment: ['turbo_shoes'] };
const setup = (raceId: string, hash: string): RaceSetup => ({
  raceId,
  levelId: 'test-track',
  configHash: hash,
  entries: [
    { id: 'p1', name: 'Anna', loadout: { training: { speed: 2 }, equipped: ['turbo_shoes'] }, inventory: { egg: 2 }, appearance },
    { id: 'p2', name: 'Bert', loadout: { training: {}, equipped: [] }, inventory: {}, appearance: { ...appearance, equipment: [] } },
  ],
});
const internal = (path: string, body: unknown, auth = `Bearer ${SECRET}`) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: auth }, body: JSON.stringify(body) });
const ticket = (race: string, pid: string, extra: Record<string, unknown> = {}) =>
  signTicket({ v: 1, pid, name: pid, race, exp: Math.floor(Date.now() / 1000) + 600, ...extra }, SECRET);
const hash = () => loadGameConfig().hash;
const until = async (cond: () => boolean, ms = 15000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 25));
  }
};

async function join(race: string, t: string) {
  const room = await new Client(base).joinOrCreate('race', { raceId: race, ticket: t });
  const state = { snap: null as SnapshotMessage | null, results: null as ResultsMessage | null, roster: [] as Array<{ id: string; appearance: unknown }>, welcomed: false };
  room.onMessage(MSG.welcome, (w: { roster: typeof state.roster }) => {
    state.roster = w.roster;
    state.welcomed = true;
  });
  room.onMessage(MSG.snapshot, (m: SnapshotMessage) => (state.snap = m));
  room.onMessage(MSG.results, (r: ResultsMessage) => (state.results = r));
  room.onMessage(MSG.self, () => {});
  room.onMessage(MSG.roster, () => {});
  room.onMessage(MSG.pong, () => {});
  await until(() => state.welcomed);
  return { room, state };
}

describe('managed races (created by Laravel)', () => {
  it('the internal API needs the service secret and the same config', async () => {
    expect((await internal('/internal/races', setup('race-1', hash()), 'Bearer wrong')).status).toBe(401);
    expect((await internal('/internal/races', setup('race-1', 'x'.repeat(64)))).status).toBe(409);
    expect((await internal('/internal/races', { ...setup('race-1', hash()), entries: [] })).status).toBe(422);
  });

  it('starts by itself when all participants are connected, admits spectators, rejects strangers, reports results', async () => {
    const res = await internal('/internal/races', setup('race-1', hash()));
    expect(await res.json()).toEqual({ raceId: 'race-1', created: true });
    const again = (await (await internal('/internal/races', setup('race-1', hash()))).json()) as { created: boolean };
    expect(again.created).toBe(false);

    await expect(join('race-1', ticket('race-1', 'p9'))).rejects.toThrow();
    const a = await join('race-1', ticket('race-1', 'p1'));
    expect(a.state.roster.find((r) => r.id === 'p1')?.appearance).toEqual(appearance);
    const b = await join('race-1', ticket('race-1', 'p2'));
    await until(() => a.state.snap?.ph === 'running');

    const spectator = await join('race-1', ticket('race-1', 'admin', { spectator: true }));
    await until(() => spectator.state.snap !== null);
    expect(spectator.state.snap!.p.map((e) => e[0]).sort()).toEqual(['p1', 'p2']);

    // Everyone who could still finish leaves: the race ends, both DNF, and the result goes to Laravel.
    await a.room.leave();
    await b.room.leave();
    await until(() => delivered.length > 0);
    expect(delivered[0]!.url).toBe('/api/internal/races/race-1/results');
    expect(delivered[0]!.auth).toBe(`Bearer ${SECRET}`);
    expect(delivered[0]!.body.standings.map((s) => s.status)).toEqual(['dnf', 'dnf']);
    await until(() => spectator.state.results !== null);
    expect(spectator.state.results!.aborted).toBe(false);
    await spectator.room.leave();
  });

  it('an aborted race ends for everyone and reports nothing', async () => {
    await internal('/internal/races', setup('race-2', hash()));
    const a = await join('race-2', ticket('race-2', 'p1'));
    const before = delivered.length;
    expect(await (await internal('/internal/races/race-2/abort', {})).json()).toEqual({ aborted: true });
    await until(() => a.state.results !== null);
    expect(a.state.results!.aborted).toBe(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(delivered.length).toBe(before);
    await a.room.leave();
  });
});
