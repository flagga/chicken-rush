import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { computeEffectiveStats, LoadoutError } from '@chicken-rush/game-core';
import { DevTicketRequestSchema } from '@chicken-rush/protocol';
import express from 'express';
import type { LoadedConfig } from './config.ts';
import { InMemoryEntries } from './entries.ts';
import { loadLevels } from './levels.ts';
import { Metrics } from './metrics.ts';
import { ProbeRoom } from './rooms/probe-room.ts';
import { RaceRoom } from './rooms/race-room.ts';
import { signTicket } from './tickets.ts';

export interface GameServerOptions {
  loaded: LoadedConfig;
  ticketSecret?: string;
  allowDevTickets?: boolean;
  levelsDir?: string;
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

  RaceRoom.deps = {
    config,
    configHash: hash,
    levels,
    entries,
    ticketSecret,
    metrics,
    onRaceFinished: (raceId) => {
      if (raceId === currentDevRaceId()) devRaceNumber++;
      entries.deleteRace(raceId);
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
        res.json(metrics.snapshot());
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

  return { gameServer, httpServer, metrics, entries, ticketSecret };
}
