import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { computeEffectiveStats, LoadoutError } from '@chicken-rush/game-core';
import { DevTicketRequestSchema, RaceSetupSchema } from '@chicken-rush/protocol';
import express from 'express';
import type { LoadedConfig } from './config.ts';
import { InMemoryEntries } from './entries.ts';
import { loadLevels } from './levels.ts';
import { Metrics } from './metrics.ts';
import { ResultReporter } from './result-reporter.ts';
import { ProbeRoom } from './rooms/probe-room.ts';
import { RaceRoom } from './rooms/race-room.ts';
import { signTicket } from './tickets.ts';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export interface GameServerOptions {
  loaded: LoadedConfig;
  ticketSecret?: string;
  allowDevTickets?: boolean;
  levelsDir?: string;
  /** Laravel's internal API for result delivery, e.g. http://127.0.0.1:8080/api/internal */
  apiInternalUrl?: string;
}

/** Dev races are numbered; when one ends, new tickets go to the next one so testers can race again. */
let devRaceNumber = 1;
export const currentDevRaceId = () => `dev-${devRaceNumber}`;
const DEV_TICKET_TTL_SECONDS = 4 * 3600;

export function createGameServer(options: GameServerOptions) {
  const { config, hash } = options.loaded;
  const metrics = new Metrics();
  const entries = new InMemoryEntries();
  const ticketSecret = options.ticketSecret || randomBytes(32).toString('hex');
  const levels = loadLevels(options.levelsDir);
  const startedAt = Date.now();
  const reporter = new ResultReporter(options.apiInternalUrl ?? 'http://127.0.0.1:8080/api/internal', ticketSecret);

  RaceRoom.deps = {
    config,
    configHash: hash,
    levels,
    entries,
    ticketSecret,
    metrics,
    onRaceFinished: (raceId, standings, info) => {
      if (raceId === currentDevRaceId()) devRaceNumber++;
      if (info.managed && !info.aborted) reporter.report(raceId, standings);
      if (!info.managed) entries.deleteRace(raceId);
    },
  };
  ProbeRoom.configHash = hash;

  const httpServer: HttpServer = createServer();
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false,
    express: (app) => {
      app.get('/health', (_req, res) => {
        res.json({ status: 'ok', service: 'game', configVersion: config.version, configHash: hash, uptimeMs: Date.now() - startedAt });
      });
      app.get('/metrics', (_req, res) => {
        res.json({ ...metrics.snapshot(), pendingResults: reporter.pendingRaces() });
      });

      // Internal API for Laravel: same shared secret as the tickets; Caddy never routes /internal from outside.
      const serviceAuth = (req: Request, res: Response, next: NextFunction) => {
        const given = createHash('sha256').update(String(req.headers.authorization ?? '')).digest();
        const expected = createHash('sha256').update(`Bearer ${ticketSecret}`).digest();
        if (!timingSafeEqual(given, expected)) return void res.status(401).json({ error: 'unauthorized' });
        next();
      };
      app.post('/internal/races', serviceAuth, express.json({ limit: '256kb' }), async (req, res) => {
        const parsed = RaceSetupSchema.safeParse(req.body);
        if (!parsed.success) return void res.status(422).json({ error: 'invalid race setup', issues: parsed.error.issues.slice(0, 5) });
        const setup = parsed.data;
        if (setup.configHash !== hash) return void res.status(409).json({ error: 'config hash mismatch', expected: hash });
        if (!levels.has(setup.levelId)) return void res.status(422).json({ error: 'unknown level' });
        if (RaceRoom.byRace.has(setup.raceId)) return void res.json({ raceId: setup.raceId, created: false });
        for (const e of setup.entries) {
          try {
            computeEffectiveStats(config, e.loadout);
          } catch (err) {
            return void res.status(422).json({ error: `invalid loadout for ${e.id}: ${err instanceof Error ? err.message : err}` });
          }
        }
        entries.setManaged(setup.raceId, setup.entries);
        await matchMaker.createRoom('race', { raceId: setup.raceId, levelId: setup.levelId, managed: true });
        res.json({ raceId: setup.raceId, created: true });
      });
      app.post('/internal/races/:raceId/abort', serviceAuth, (req, res) => {
        const room = RaceRoom.byRace.get(String(req.params.raceId));
        room?.abort();
        res.json({ aborted: Boolean(room) });
      });
      if (options.allowDevTickets) {
        // Temporary until Laravel issues tickets (M6): anyone who can reach the server may join the dev race.
        app.post('/dev/ticket', express.json({ limit: '4kb' }), (req, res) => {
          const parsed = DevTicketRequestSchema.safeParse(req.body);
          if (!parsed.success) return void res.status(422).json({ error: 'invalid request' });
          const { name, admin, training, equipped, inventory } = parsed.data;
          const loadout = { training, equipped };
          try {
            computeEffectiveStats(config, loadout);
          } catch (e) {
            return void res.status(422).json({ error: e instanceof LoadoutError ? e.message : 'invalid loadout' });
          }
          if (Object.keys(inventory).some((id) => !config.specialItems.some((s) => s.id === id))) {
            return void res.status(422).json({ error: 'unknown special item' });
          }
          const pid = `dev-${randomUUID().slice(0, 8)}`;
          const raceId = currentDevRaceId();
          entries.set(raceId, { id: pid, name, loadout, inventory });
          const ticket = signTicket({ v: 1, pid, name, race: raceId, exp: Math.floor(Date.now() / 1000) + DEV_TICKET_TTL_SECONDS, admin }, ticketSecret);
          res.json({ ticket, playerId: pid, raceId });
        });
      }
    },
  });
  gameServer.define('probe', ProbeRoom);
  gameServer.define('race', RaceRoom).filterBy(['raceId']);

  return { gameServer, httpServer, metrics, entries, ticketSecret, reporter };
}
