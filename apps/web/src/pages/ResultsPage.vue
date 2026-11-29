<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import { api } from '../api';

interface Result { rank: number; name: string; chickenName: string; status: string; finishMs: number | null; deaths: number; hitsDealt: number; appearance: { color: string; hair: string; accessories: string[]; equipment: string[] } | null }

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
    <p v-if="published === false" class="rounded bg-amber-100 p-3">Das Ergebnis wird gerade geprüft und gleich veröffentlicht.</p>
    <template v-else-if="published">
      <section class="flex items-end justify-center gap-4">
        <div v-for="r in [podium[1], podium[0], podium[2]].filter(Boolean)" :key="r!.name" class="flex flex-col items-center">
          <ChickenPreview v-if="r!.appearance" :appearance="r!.appearance" />
          <div class="font-semibold">{{ r!.chickenName }}</div>
          <div class="text-sm text-stone-600">{{ r!.name }} · {{ fmt(r!.finishMs) }}</div>
          <div class="mt-1 flex w-28 items-start justify-center rounded-t bg-amber-400 pt-2 text-2xl font-bold" :style="{ height: `${[0, 110, 80, 60][r!.rank]}px` }">{{ r!.rank }}</div>
        </div>
      </section>
      <table class="w-full rounded border border-amber-200 bg-white text-sm tabular-nums">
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
