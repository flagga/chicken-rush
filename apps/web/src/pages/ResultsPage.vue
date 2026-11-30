<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import { api } from '../api';
import { session } from '../session';

interface Result { rank: number; name: string; chickenName: string; status: string; finishMs: number | null; deaths: number; hitsDealt: number; appearance: { color: string; hair: string; equipment: string[] } | null }

const published = ref<boolean | null>(null);
const results = ref<Result[]>([]);
onMounted(async () => {
  const r = await api<{ published: boolean; results?: Result[] }>('/results');
  published.value = r.published;
  results.value = r.results ?? [];
});
const podium = computed(() => results.value.filter((r) => r.status === 'finished' && r.rank <= 3));
const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);
</script>

<template>
  <main class="mx-auto max-w-3xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">Ergebnis</h1>
    <p v-if="published === false" class="card p-4">{{ session.event?.state === 'finished' ? 'Das Ergebnis wird gerade geprüft und gleich veröffentlicht.' : 'Noch kein Ergebnis – das Rennen hat noch nicht stattgefunden.' }}</p>
    <template v-else-if="published">
      <!-- Winners standing on the delivered podium art (2nd left, 1st centre, 3rd right). -->
      <section class="relative mx-auto max-w-xl">
        <div class="grid grid-cols-3 items-end">
          <div v-for="(r, i) in [podium[1], podium[0], podium[2]]" :key="i" class="flex flex-col items-center text-center" :style="{ marginBottom: `${[-24, 12, -44][i]}px` }">
            <template v-if="r">
              <div class="w-32"><ChickenPreview v-if="r.appearance" :appearance="r.appearance" /></div>
              <div class="font-semibold">{{ r.chickenName }}</div>
              <div class="text-sm text-stone-600">{{ r.name }} · {{ fmt(r.finishMs) }}</div>
            </template>
          </div>
        </div>
        <img src="/art/ui/ui_podium.png" alt="" class="relative z-[-1] mt-2 w-full" />
      </section>
      <table class="w-full card text-sm tabular-nums">
        <tr class="text-left text-stone-500"><th class="px-3 py-2">Platz</th><th>Huhn</th><th>Name</th><th class="text-right">Zeit</th><th class="px-3 text-right">Abstürze</th></tr>
        <tr v-for="r in results" :key="r.name" class="border-t">
          <td class="px-3 py-2">{{ r.status === 'dnf' ? 'DNF' : r.rank + '.' }}</td>
          <td>{{ r.chickenName }}</td>
          <td>{{ r.name }}</td>
          <td class="text-right">{{ fmt(r.finishMs) }}</td>
          <td class="px-3 text-right">{{ r.deaths }}</td>
        </tr>
      </table>
    </template>
  </main>
</template>
