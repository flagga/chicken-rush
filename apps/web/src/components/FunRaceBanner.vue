<script setup lang="ts">
import { ref, watch } from 'vue';
import { api } from '../api';
import { sfx } from '../audio';
import { LEVEL_LABEL } from '../labels';
import { session } from '../session';

/** "Fun race open – join?" for signed-in players; once it runs: jump in (participants) or watch. */
interface Fun {
  status: string;
  levelId: string;
  count: number;
  joined: boolean | null;
}
const fun = ref<Fun | null>(null);
const busy = ref(false);

async function refresh() {
  fun.value = session.me && session.event?.funRace ? (await api<{ fun: Fun | null }>('/fun-race')).fun : null;
}
watch(() => [session.event?.funRace?.status, session.event?.funRace?.count, session.me?.id], () => void refresh().catch(() => {}), { immediate: true });
// A new sign-up is announced with a cluck.
watch(() => session.event?.funRace?.status, (now, before) => now === 'signup' && before !== 'signup' && sfx('round_start'));

async function join(on: boolean) {
  busy.value = true;
  try {
    fun.value = (await api<{ fun: Fun | null }>('/fun-race', { method: 'POST', body: { join: on } })).fun;
    if (on) sfx('bok_happy', { volume: 0.7 });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="fun" class="flex flex-wrap items-center justify-center gap-3 bg-green-600 px-4 py-2 text-center font-semibold text-white">
    <template v-if="fun.status === 'signup'">
      <span>🏁 Spaßrennen: {{ LEVEL_LABEL[fun.levelId] ?? fun.levelId }} · {{ fun.count }} {{ fun.count === 1 ? 'Huhn' : 'Hühner' }} dabei</span>
      <button v-if="!fun.joined" :disabled="busy" class="btn btn-sm" @click="join(true)">Mitmachen</button>
      <template v-else>
        <span class="text-green-100">Du bist dabei – gleich geht's los!</span>
        <button :disabled="busy" class="btn-ghost text-sm text-ink" @click="join(false)">Doch nicht</button>
      </template>
    </template>
    <template v-else-if="fun.status === 'running'">
      <span>🏁 Das Spaßrennen läuft!</span>
      <RouterLink to="/rennen" class="btn btn-sm">{{ fun.joined ? 'Jetzt einsteigen' : 'Zuschauen' }}</RouterLink>
    </template>
  </div>
</template>
