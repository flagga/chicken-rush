<script setup lang="ts">
import Phaser from 'phaser';
import type { ResultsMessage } from '@chicken-rush/game-core';
import { onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api';
import { gameConfig, levels } from '../game/data';
import { RaceConnection } from '../game/net/RaceConnection';
import { RaceScene } from '../game/RaceScene';

/** The real race: ticket from Laravel, reconnects by itself (the same ticket takes over the same chicken). */
const route = useRoute();
const host = ref<HTMLDivElement>();
const status = ref<'loading' | 'none' | 'race' | 'reconnecting'>('loading');
const message = ref('');
const results = ref<ResultsMessage | null>(null);
const spectator = ref(false);
const conn = shallowRef<RaceConnection>();
let game: Phaser.Game | undefined;
let leaving = false;

async function ticket(): Promise<{ raceId: string; ticket: string; spectator: boolean } | null> {
  if (route.query.admin) {
    const t = await api<{ raceId: string; ticket: string }>('/admin/race/ticket');
    return { ...t, spectator: true };
  }
  const c = await api<{ race: { id: string } | null; ticket?: string; participant?: boolean }>('/race/current');
  return c.race?.id && c.ticket ? { raceId: c.race.id, ticket: c.ticket, spectator: !c.participant } : null;
}

async function connect() {
  try {
    const t = await ticket();
    if (!t) {
      status.value = 'none';
      return;
    }
    spectator.value = t.spectator;
    const c = new RaceConnection(gameConfig, levels, {
      results: (r) => (results.value = r),
      closed: (code) => {
        if (leaving) return;
        if (code === 4001) return void (message.value = 'Diese Sitzung wurde in einem anderen Tab übernommen.');
        status.value = 'reconnecting';
        setTimeout(() => window.location.reload(), 1000);
      },
    });
    await c.connect(`${location.protocol}//${location.host}/game`, t.raceId, t.ticket);
    conn.value = c;
    status.value = 'race';
    requestAnimationFrame(() => {
      game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: 960, height: 540, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY }, disableContextMenu: true });
      game.scene.add('race', RaceScene, true, { conn: c });
    });
  } catch (e) {
    status.value = 'none';
    message.value = e instanceof Error ? e.message : String(e);
  }
}

onMounted(connect);
onUnmounted(() => {
  leaving = true;
  conn.value?.leave();
  game?.destroy(true);
});

const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);
</script>

<template>
  <main class="p-4">
    <p v-if="status === 'loading'">Verbinde …</p>
    <div v-else-if="status === 'none'" class="mx-auto max-w-xl rounded border border-amber-200 bg-white p-4">
      <p>Gerade läuft kein Rennen.</p>
      <p v-if="message" class="mt-2 text-sm text-red-600">{{ message }}</p>
      <RouterLink to="/lobby" class="mt-2 inline-block underline">Zur Lobby</RouterLink>
    </div>
    <section v-else class="flex flex-col gap-4 lg:flex-row">
      <div class="min-w-0 flex-1">
        <div ref="host" class="aspect-video max-h-[calc(100vh-8rem)] w-full overflow-hidden rounded border border-amber-300 bg-sky-100" />
        <p v-if="status === 'reconnecting'" class="mt-2 text-sm text-amber-700">Verbindung verloren – verbinde neu, dein Huhn wartet …</p>
        <p v-if="message" class="mt-2 text-sm text-red-600">{{ message }}</p>
        <p class="mt-2 text-sm text-stone-600">
          <template v-if="spectator">Du schaust zu.</template>
          <template v-else>A/D ←/→ · Leertaste · Shift · F Flügelschlag · 1–9 Items · Tab Seite</template>
        </p>
      </div>
      <aside v-if="results" class="w-full shrink-0 rounded border border-amber-200 bg-white p-3 text-sm lg:w-72">
        <h2 class="mb-2 font-semibold">{{ results.aborted ? 'Rennen abgebrochen' : 'Zieleinlauf (vorläufig)' }}</h2>
        <table class="w-full tabular-nums">
          <tr v-for="s in results.standings" :key="s.id" :class="s.id === conn?.you ? 'font-semibold' : ''">
            <td class="pr-2">{{ s.status === 'dnf' ? 'DNF' : s.rank + '.' }}</td>
            <td class="pr-2">{{ conn?.labelOf(s.id) }}</td>
            <td class="text-right">{{ fmt(s.finishMs) }}</td>
          </tr>
        </table>
        <p class="mt-2 text-xs text-stone-500">Das offizielle Ergebnis veröffentlicht der Admin nach der Prüfung.</p>
      </aside>
    </section>
  </main>
</template>
