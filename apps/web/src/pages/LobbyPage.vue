<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, formatTime } from '../api';
import { refreshEvent, refreshMe, session } from '../session';

interface Lobby { state: string; racePlannedAt: string | null; players: Array<{ name: string; ready: boolean }>; readyCount: number; ready: boolean }

const router = useRouter();
const lobby = ref<Lobby | null>(null);
const error = ref('');
let timer: ReturnType<typeof setInterval> | undefined;

async function load() {
  lobby.value = await api<Lobby>('/lobby');
  // As soon as the admin starts, go to the race.
  if (lobby.value.state === 'racing') {
    const current = await api<{ race: { status: string } | null }>('/race/current');
    if (current.race?.status === 'running') await router.push('/rennen');
  }
}

onMounted(() => {
  void load();
  timer = setInterval(() => void load().catch(() => {}), 3000);
});
onUnmounted(() => clearInterval(timer));

async function setReady(ready: boolean) {
  if (ready && !confirm('Bereit? Danach kannst du Quiz, Shop, Training-Käufe und Aussehen nicht mehr ändern – außer du hebst „Bereit“ wieder auf.')) return;
  error.value = '';
  try {
    lobby.value = await api<Lobby>('/lobby/ready', { method: 'PUT', body: { ready } });
    await Promise.all([refreshMe(), refreshEvent()]);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <main v-if="lobby" class="mx-auto max-w-3xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">Lobby</h1>
    <p v-if="lobby.state !== 'lobby' && lobby.state !== 'racing'" class="rounded bg-amber-100 p-3">Die Lobby ist noch nicht offen. Der Admin öffnet sie kurz vor dem Rennen.</p>
    <template v-else>
      <section class="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-200 bg-white p-4">
        <div>
          <div class="text-lg font-semibold">{{ lobby.ready ? '✅ Du bist bereit' : 'Bist du bereit?' }}</div>
          <div class="text-sm text-stone-600">
            {{ lobby.readyCount }} von {{ lobby.players.length }} bereit
            <span v-if="lobby.racePlannedAt"> · Start geplant um {{ formatTime(lobby.racePlannedAt, session.event?.timezone ?? 'Europe/Vienna') }}</span>
          </div>
        </div>
        <button v-if="!lobby.ready" :disabled="lobby.state !== 'lobby'" class="rounded bg-green-600 px-5 py-2 text-lg font-semibold text-white disabled:opacity-40" @click="setReady(true)">Bereit</button>
        <button v-else :disabled="lobby.state !== 'lobby'" class="rounded border px-4 py-2 disabled:opacity-40" @click="setReady(false)">Doch nicht bereit</button>
      </section>
      <p v-if="error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>
      <p v-if="lobby.state === 'racing'" class="rounded bg-green-100 p-3 font-semibold">Das Rennen läuft! <RouterLink to="/rennen" class="underline">Zum Rennen</RouterLink></p>

      <section class="rounded border border-amber-200 bg-white p-4">
        <h2 class="mb-2 font-semibold">Steuerung</h2>
        <ul class="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          <li><kbd>A</kbd>/<kbd>D</kbd> oder <kbd>←</kbd>/<kbd>→</kbd> laufen</li>
          <li><kbd>Leertaste</kbd> springen (halten = höher, Gleitschirm-Rucksack: im Fall halten)</li>
          <li><kbd>Shift</kbd> sprinten (kostet Ausdauer)</li>
          <li><kbd>F</kbd> Flügelschlag – schubst das Huhn vor dir</li>
          <li><kbd>1</kbd>–<kbd>9</kbd> Items, <kbd>Tab</kbd> nächste Item-Seite</li>
          <li>Absturz: zurück zum letzten Checkpoint, die Uhr läuft weiter</li>
        </ul>
        <RouterLink to="/training" class="mt-2 inline-block text-sm underline">Vorher noch im Training üben</RouterLink>
      </section>

      <section class="rounded border border-amber-200 bg-white p-4">
        <h2 class="mb-2 font-semibold">Hühner in der Lobby</h2>
        <ul class="grid grid-cols-2 gap-1 text-sm sm:grid-cols-3">
          <li v-for="p in lobby.players" :key="p.name">{{ p.ready ? '✅' : '⏳' }} {{ p.name }}</li>
        </ul>
      </section>
    </template>
  </main>
</template>
