import type { AddressInfo } from 'node:net';
import { Client, type Room } from '@colyseus/sdk';
import { encodeInput, NO_RACE_INPUT, type SelfMessage, type SnapshotMessage, type WelcomeMessage } from '@chicken-rush/game-core';
import { MSG } from '@chicken-rush/protocol';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadGameConfig } from '../src/config.ts';
import { createGameServer } from '../src/server.ts';

let server: ReturnType<typeof createGameServer>;
let base: string;

beforeAll(async () => {
  server = createGameServer({ loaded: loadGameConfig(), ticketSecret: 'test-secret', allowDevTickets: true });
  await server.gameServer.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await server.gameServer.gracefullyShutdown(false);
});

async function ticket(name: string, extra: Record<string, unknown> = {}) {
  const res = await fetch(`${base}/dev/ticket`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ...extra }) });
  expect(res.status).toBe(200);
  return (await res.json()) as { ticket: string; playerId: string; raceId: string };
}

interface TestClient {
  room: Room;
  welcome: WelcomeMessage;
  self: SelfMessage | null;
  snap: SnapshotMessage | null;
  closedWith: number | null;
}

async function join(t: string, raceId = 'dev-1'): Promise<TestClient> {
  const room = await new Client(base).joinOrCreate('race', { raceId, ticket: t });
  const c: TestClient = { room, welcome: null as unknown as WelcomeMessage, self: null, snap: null, closedWith: null };
  const welcomed = new Promise<void>((resolve) => room.onMessage(MSG.welcome, (m: WelcomeMessage) => ((c.welcome = m), resolve())));
  room.onMessage(MSG.self, (m: SelfMessage) => (c.self = m));
  room.onMessage(MSG.snapshot, (m: SnapshotMessage) => (c.snap = m));
  room.onMessage(MSG.roster, () => {});
  room.onMessage(MSG.results, () => {});
  room.onMessage(MSG.pong, () => {});
  room.onLeave((code) => (c.closedWith = code));
  await welcomed;
  return c;
}

const until = async (cond: () => boolean, ms = 8000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 20));
  }
};

describe('race room', () => {
  let admin: TestClient;
  let other: TestClient;
  let otherTicket: string;

  it('rejects joins without a valid ticket', async () => {
    await expect(new Client(base).joinOrCreate('race', { raceId: 'dev-1', ticket: 'forged.ticket' })).rejects.toThrow();
  });

  it('lets players join, the admin start, and moves chickens only from server-side simulation', async () => {
    admin = await join((await ticket('Admin', { admin: true })).ticket);
    const o = await ticket('Henne', { equipped: ['turbo_shoes'], inventory: { egg: 2 } });
    otherTicket = o.ticket;
    other = await join(o.ticket);
    expect(other.welcome.roster.map((r) => r.name).sort()).toEqual(['Admin', 'Henne']);

    other.room.send(MSG.start); // not an admin: ignored
    await new Promise((r) => setTimeout(r, 200));
    expect(other.snap?.ph).toBe('lobby');

    admin.room.send(MSG.start);
    await until(() => other.snap?.ph === 'running');

    // a forged position is not a valid input message and must be ignored
    const rejectedBefore = server.metrics.snapshot().rejectedMessages;
    other.room.send(MSG.input, { s: 1, b: 0, x: 99999, y: 0 });
    await until(() => server.metrics.snapshot().rejectedMessages > rejectedBefore);

    const startX = other.self!.s.x;
    let seq = 10;
    const timer = setInterval(() => other.room.send(MSG.input, encodeInput(seq++, { ...NO_RACE_INPUT, right: true })), 1000 / 60);
    await until(() => (other.self?.s.x ?? 0) > startX + 100);
    clearInterval(timer);
    expect(other.self!.s.x).toBeLessThan(99999);
    expect(other.self!.ack).toBeGreaterThan(10);
    expect(admin.snap!.p.find((e) => e[0] === other.welcome.you)![1]).toBeGreaterThan(startX * 10);
  });

  it('a reconnect with the same ticket takes over the same chicken and closes the old connection', async () => {
    const xBefore = other.self!.s.x;
    const again = await join(otherTicket);
    await until(() => other.closedWith !== null);
    expect(other.closedWith).toBe(4001);
    expect(again.welcome.you).toBe(other.welcome.you);
    expect(again.welcome.roster).toHaveLength(2);
    await until(() => again.self !== null);
    expect(again.self!.s.x).toBeGreaterThanOrEqual(xBefore - 1);
    expect(again.self!.inv).toEqual({ egg: 2 });
  });

  it('does not let new players join a running race', async () => {
    const late = await ticket('Spät');
    expect(late.raceId).toBe('dev-1');
    await expect(new Client(base).joinOrCreate('race', { raceId: 'dev-1', ticket: late.ticket })).rejects.toThrow();
  });

  it('keeps the simulation within the tick budget', () => {
    const m = server.metrics.snapshot();
    expect(m.ticks).toBeGreaterThan(100);
    expect(m.tickMs.p95).toBeLessThan(m.tickMs.budget);
  });
});
