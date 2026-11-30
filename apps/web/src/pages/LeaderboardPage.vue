<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api } from '../api';

const entries = ref<Array<{ rank: number; name: string; correct: number; answered: number; me: boolean }>>([]);
onMounted(async () => (entries.value = (await api<{ entries: typeof entries.value }>('/leaderboard/quiz')).entries));
</script>

<template>
  <main class="mx-auto max-w-xl p-4">
    <h1 class="mb-1 text-2xl font-bold">Quizrangliste</h1>
    <p class="mb-3 text-stone-600">Richtige Tipps. Guthaben und Ausrüstung bleiben bis zum Rennen geheim.</p>
    <p v-if="!entries.length" class="card p-4 text-stone-600">Noch keine Tipps abgegeben – die Rangliste füllt sich, sobald die erste Quizrunde läuft.</p>
    <table v-else class="w-full card tabular-nums">
      <tr v-for="e in entries" :key="e.name" :class="e.me ? 'bg-amber-100 font-semibold' : ''" class="border-b border-amber-100 last:border-0">
        <td class="px-3 py-2">{{ e.rank }}.</td>
        <td class="px-3 py-2">{{ e.name }}</td>
        <td class="px-3 py-2 text-right">{{ e.correct }} / {{ e.answered }}</td>
      </tr>
    </table>
  </main>
</template>
