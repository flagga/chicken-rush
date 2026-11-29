import { loadGameConfig } from './config.ts';
import { createGameServer } from './server.ts';

const port = Number(process.env.GAME_PORT ?? 2567);
const host = process.env.GAME_HOST ?? '0.0.0.0';
const loaded = loadGameConfig();
const allowDevTickets = process.env.ALLOW_DEV_TICKETS === '1';
if (!process.env.GAME_SERVICE_SECRET) console.warn('GAME_SERVICE_SECRET not set: using a random per-process ticket secret');

const apiInternalUrl = process.env.API_INTERNAL_URL ?? `http://127.0.0.1:${process.env.PORT ?? 8080}/api/internal`;
const { gameServer } = createGameServer({ loaded, ticketSecret: process.env.GAME_SERVICE_SECRET, allowDevTickets, apiInternalUrl });
await gameServer.listen(port, host);
console.log(JSON.stringify({ msg: 'game server listening', port, configVersion: loaded.config.version, configHash: loaded.hash, allowDevTickets }));
