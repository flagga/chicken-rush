/**
 * Load test for the multiplayer race (IMPLEMENTATION_PLAN M2/M9): N bot clients join via dev tickets,
 * race the level with the same physics as the server, flap at each other and report latency and server metrics.
 *
 *   node tests/load/race-bots.ts --url http://localhost:8080 --bots 25 --duration 480
 *
 * Needs a server with ALLOW_DEV_TICKETS=1 and no race currently running.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { Client, type Room } from '@colyseus/sdk';
import {
  computeEffectiveStats,
  encodeInput,
  NO_RACE_INPUT,
  compileLevel,
  searchRoute,
  type InputFrame,
  type ResultsMessage,
  type SelfMessage,
  type SimContext,
  type SnapshotMessage,
} from '@chicken-rush/game-core';
import { MSG, parseGameConfig, parseLevel } from '@chicken-rush/protocol';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:8080' },
    bots: { type: 'string', default: '25' },
    duration: { type: 'string', default: '480' },
    level: { type: 'string', default: 'test-track' },
    flap: { type: 'string', default: '0.002' },
    workers: { type: 'string', default: '4' },
  },
});

const root = new URL('../../', import.meta.url);
const config = parseGameConfig(JSON.parse(readFileSync(new URL('packages/protocol/data/game-config.json', root), 'utf8')));
const level = compileLevel(parseLevel(JSON.parse(readFileSync(new URL(`levels/${args.level}.json`, root), 'utf8'))));
const ctx: SimContext = { config, level, stats: computeEffectiveStats(config, { training: {}, equipped: [] }) };
const TICK_MS = 1000 / config.physics.tickRate;
const endpoint = `${args.url}/game`;

console.log('planning route for the standard chicken …');
const basePlan = searchRoute(ctx, { beamWidth: 48 });
if (!basePlan.finished) throw new Error('route search could not finish the level');

interface Bot {
  name: string;
  room: Room;
  seq: number;
  self: SelfMessage | null;
  phase: SnapshotMessage['ph'];
  startTick: number | null;
  plan: { from: number; inputs: InputFrame[] } | null;
  lastDeaths: number;
  wasKnocked: boolean;
  rtts: number[];
  snapGaps: number[];
  lastSnapAt: number;
  results: ResultsMessage | null;
  replans: number;
  lastReplanAt: number;
  planning: boolean;
}

async function ticket(name: string, admin: boolean) {
  const res = await fetch(`${endpoint}/dev/ticket`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, admin }) });
  if (!res.ok) throw new Error(`ticket failed: ${res.status} (ALLOW_DEV_TICKETS=1?)`);
  return (await res.json()) as { ticket: string; raceId: string };
}

async function spawnBot(i: number): Promise<Bot> {
  const name = `Bot ${String(i + 1).padStart(2, '0')}`;
  const t = await ticket(name, i === 0);
  const room = await new Client(endpoint).joinOrCreate('race', { raceId: t.raceId, ticket: t.ticket });
  const bot: Bot = { name, room, seq: 0, self: null, phase: 'lobby', startTick: null, plan: null, lastDeaths: 0, wasKnocked: false, rtts: [], snapGaps: [], lastSnapAt: 0, results: null, replans: 0, lastReplanAt: 0, planning: false };
  room.onMessage(MSG.welcome, () => {});
  room.onMessage(MSG.roster, () => {});
  room.onMessage(MSG.self, (m: SelfMessage) => (bot.self = m));
  room.onMessage(MSG.snapshot, (m: SnapshotMessage) => {
    const now = performance.now();
    if (bot.lastSnapAt) bot.snapGaps.push(now - bot.lastSnapAt);
    bot.lastSnapAt = now;
    bot.phase = m.ph;
    bot.startTick = m.st;
  });
  room.onMessage(MSG.pong, (m: { sentAt: number }) => bot.rtts.push(Date.now() - m.sentAt));
  room.onMessage(MSG.results, (r: ResultsMessage) => (bot.results = r));
  return bot;
}

const REPLAN_COOLDOWN_MS = 1500;
const FLAP_CHANCE = Number(args.flap);
const workers = Array.from({ length: Number(args.workers) }, () => new Worker(new URL('./planner-worker.ts', import.meta.url), { workerData: { level: args.level } }));
const waiting = new Map<number, Bot>();
let nextJob = 0;
for (const w of workers) {
  w.on('message', (m: { id: number; from: number; bits: number[] }) => {
    const bot = waiting.get(m.id);
    waiting.delete(m.id);
    if (!bot) return;
    bot.planning = false;
    if (m.bits.length) bot.plan = { from: m.from, inputs: m.bits.map((b) => ({ left: (b & 1) > 0, right: (b & 2) > 0, jump: (b & 4) > 0, sprint: (b & 8) > 0 })) };
  });
}

function botInput(bot: Bot): InputFrame & { flap: boolean; item: null } {
  const s = bot.self;
  if (!s || bot.phase !== 'running' || bot.startTick === null || s.s.status !== 'alive') return NO_RACE_INPUT;
  const localTick = s.t + (bot.seq - s.ack);
  const knocked = s.c.knockback > 0;
  if (!bot.plan) bot.plan = { from: bot.startTick, inputs: basePlan.inputs };
  const offPlan = s.s.deaths !== bot.lastDeaths || (bot.wasKnocked && !knocked) || localTick - bot.plan.from >= bot.plan.inputs.length;
  bot.wasKnocked = knocked;
  const now = performance.now();
  // Re-plan after a respawn, a knockback or when the plan is used up, in a worker thread.
  if (offPlan && !bot.planning && now - bot.lastReplanAt > REPLAN_COOLDOWN_MS) {
    bot.planning = true;
    bot.lastDeaths = s.s.deaths;
    bot.lastReplanAt = now;
    bot.replans++;
    const id = nextJob++;
    waiting.set(id, bot);
    workers[id % workers.length]!.postMessage({ id, state: s.s, tick: s.t });
  }
  const planned = bot.plan.inputs[localTick - bot.plan.from] ?? { ...NO_RACE_INPUT, right: true, jump: localTick % 40 < 12 };
  return { ...planned, flap: Math.random() < FLAP_CHANCE, item: null };
}

const bots: Bot[] = [];
const n = Number(args.bots);
for (let i = 0; i < n; i++) bots.push(await spawnBot(i));
console.log(`${n} bots joined, starting race`);
bots[0]!.room.send(MSG.start);

const started = performance.now();
let ticksSent = 0;
const loop = setInterval(() => {
  const due = Math.floor((performance.now() - started) / TICK_MS);
  while (ticksSent < due) {
    ticksSent++;
    for (const bot of bots) bot.room.send(MSG.input, encodeInput(++bot.seq, botInput(bot)));
  }
}, 4);
const pings = setInterval(() => bots.forEach((b) => b.room.send(MSG.ping, Date.now())), 2000);

const deadline = started + Number(args.duration) * 1000 + config.race.countdownSeconds * 1000 + 5000;
await new Promise<void>((resolve) => {
  const check = setInterval(() => {
    if (bots[0]!.results || performance.now() > deadline) {
      clearInterval(check);
      resolve();
    }
  }, 250);
});
clearInterval(loop);
clearInterval(pings);

const pct = (arr: number[], p: number) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]!) : 0;
};
const allRtt = bots.flatMap((b) => b.rtts);
const allGaps = bots.flatMap((b) => b.snapGaps);
const standings = bots[0]!.results?.standings ?? [];
const metrics = await (await fetch(`${endpoint}/metrics`)).json();

console.log(JSON.stringify(
  {
    bots: n,
    raceSeconds: Math.round((performance.now() - started) / 1000),
    finished: standings.filter((s) => s.status === 'finished').length,
    dnf: standings.filter((s) => s.status === 'dnf').length,
    finishTimesS: standings.filter((s) => s.finishMs !== null).map((s) => Math.round(s.finishMs! / 100) / 10),
    hitsDealt: standings.reduce((a, s) => a + s.hitsDealt, 0),
    deaths: standings.reduce((a, s) => a + s.deaths, 0),
    replans: bots.reduce((a, b) => a + b.replans, 0),
    clientRttMs: { p50: pct(allRtt, 0.5), p95: pct(allRtt, 0.95), max: pct(allRtt, 1) },
    snapshotGapMs: { p50: pct(allGaps, 0.5), p95: pct(allGaps, 0.95), max: pct(allGaps, 1) },
    server: metrics,
  },
  null,
  2,
));
bots.forEach((b) => void b.room.leave());
workers.forEach((w) => void w.terminate());
setTimeout(() => process.exit(0), 500);
