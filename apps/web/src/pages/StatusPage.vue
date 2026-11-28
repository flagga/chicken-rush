<script setup lang="ts">
import { Client } from '@colyseus/sdk';
import { onMounted, onUnmounted, ref } from 'vue';
import { gameConfig } from '../game/data';

type Check = { state: 'pending' | 'ok' | 'error'; detail: string };

const api = ref<Check>({ state: 'pending', detail: '' });
const game = ref<Check>({ state: 'pending', detail: '' });
const apiHash = ref('');
const gameHash = ref('');
let leave: (() => void) | undefined;

async function checkApi() {
  try {
    const res = await fetch('/api/health', { headers: { Accept: 'application/json' } });
    const body = await res.json();
    apiHash.value = body.configHash ?? '';
    api.value = { state: res.ok ? 'ok' : 'error', detail: `db: ${body.db}, config ${body.configVersion}` };
  } catch (e) {
    api.value = { state: 'error', detail: String(e) };
  }
}

async function checkGame() {
  try {
    const client = new Client(`${location.protocol}//${location.host}/game`);
    const room = await client.joinOrCreate('probe');
    leave = () => void room.leave();
    room.onMessage('welcome', (msg: { configHash: string }) => (gameHash.value = msg.configHash));
    room.onMessage('pong', (msg: { sentAt: number }) => {
      game.value = { state: 'ok', detail: `WebSocket verbunden, Roundtrip ${Date.now() - msg.sentAt} ms` };
    });
    room.send('ping', Date.now());
  } catch (e) {
    game.value = { state: 'error', detail: String(e) };
  }
}

onMounted(() => {
  void checkApi();
  void checkGame();
});
onUnmounted(() => leave?.());

const badge = (c: Check) => ({ pending: '⏳', ok: '✅', error: '❌' })[c.state];
</script>

<template>
  <main class="mx-auto max-w-2xl p-4">
    <h1 class="mb-4 text-2xl font-bold">Systemstatus</h1>
    <ul class="space-y-3">
      <li class="rounded border border-amber-200 bg-white p-3">✅ <strong>SPA</strong> geladen (Client-Config {{ gameConfig.version }})</li>
      <li class="rounded border border-amber-200 bg-white p-3">{{ badge(api) }} <strong>API</strong> <span class="text-sm text-stone-600">{{ api.detail }}</span></li>
      <li class="rounded border border-amber-200 bg-white p-3">{{ badge(game) }} <strong>Game-Server</strong> <span class="text-sm text-stone-600">{{ game.detail }}</span></li>
      <li v-if="apiHash && gameHash" class="rounded border border-amber-200 bg-white p-3">
        {{ apiHash === gameHash ? '✅' : '❌' }} <strong>Config-Hash</strong> API und Game-Server
        <code class="block break-all text-xs text-stone-500">{{ apiHash }}</code>
      </li>
    </ul>
  </main>
</template>
