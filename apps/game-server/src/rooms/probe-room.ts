import { Room, type Client } from '@colyseus/core';

/** M0 connectivity check: proves WebSocket upgrade through the proxy works. Replaced by the race room in M2. */
export class ProbeRoom extends Room {
  static configHash = '';
  override maxClients = 50;

  override onCreate(): void {
    this.onMessage('ping', (client, sentAt: unknown) => {
      client.send('pong', { sentAt: typeof sentAt === 'number' ? sentAt : null, serverTime: Date.now() });
    });
  }

  override onJoin(client: Client): void {
    client.send('welcome', { configHash: ProbeRoom.configHash, serverTime: Date.now() });
  }
}
