import { createServer } from 'node:http';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { loadGameConfig } from './config.ts';
import { ProbeRoom } from './rooms/probe-room.ts';

const port = Number(process.env.GAME_PORT ?? 2567);
const host = process.env.GAME_HOST ?? '0.0.0.0';
const { config, hash } = loadGameConfig();
const startedAt = Date.now();

ProbeRoom.configHash = hash;

const httpServer = createServer();
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
  greet: false,
  express: (app) => {
    app.get('/health', (_req, res) => {
      res.json({ status: 'ok', service: 'game', configVersion: config.version, configHash: hash, uptimeMs: Date.now() - startedAt });
    });
  },
});
gameServer.define('probe', ProbeRoom);

await gameServer.listen(port, host);
console.log(JSON.stringify({ msg: 'game server listening', port, configVersion: config.version, configHash: hash }));
