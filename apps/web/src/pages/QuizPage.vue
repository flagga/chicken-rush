<script setup lang="ts">
import { sfx } from '../audio';
import { onMounted, reactive, ref } from 'vue';
import { api, formatTime } from '../api';
import { refreshMe, session } from '../session';

interface Target { assignmentId: number; name: string; guess?: number; actual?: number; correct?: boolean }
interface Question { id: number; prompt: string; options: Array<{ id: number; label: string }>; submitted: boolean; targets?: Target[]; correctCount?: number }
interface Round { index: number; opensAt: string | null; open: boolean; questions: Question[] }

const rounds = ref<Round[]>([]);
const picks = reactive<Record<number, number>>({});
const busy = ref<number | null>(null);
const error = ref('');
const lastReward = ref<{ questionId: number; coins: number; correct: number } | null>(null);

async function load() {
  rounds.value = (await api<{ rounds: Round[] }>('/quiz')).rounds;
  session.newRound = null;
}

onMounted(load);

const label = (q: Question, id?: number) => q.options.find((o) => o.id === id)?.label ?? '–';
const ready = (q: Question) => (q.targets ?? []).every((t) => picks[t.assignmentId]);

async function submit(q: Question) {
  busy.value = q.id;
  error.value = '';
  try {
    const r = await api<{ correctCount: number; coinsEarned: number; targets: Target[] }>(`/quiz/questions/${q.id}/submit`, {
      method: 'POST',
      body: { guesses: (q.targets ?? []).map((t) => ({ assignmentId: t.assignmentId, optionId: picks[t.assignmentId] })) },
    });
    lastReward.value = { questionId: q.id, coins: r.coinsEarned, correct: r.correctCount };
    sfx(r.correctCount > 0 ? 'quiz_correct' : 'quiz_wrong', { volume: 0.7 });
    if (r.coinsEarned > 0) setTimeout(() => sfx('coins', { volume: 0.6 }), 350);
    await Promise.all([load(), refreshMe()]);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <main class="mx-auto max-w-3xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">Quiz</h1>
    <p class="text-stone-600">Was haben deine Kollegen geantwortet? Pro Frage drei Tipps, gemeinsam abgeben. 100 Coins pro Treffer, 200 für jede vollständige Runde.</p>
    <p v-if="error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>

    <section v-for="round in rounds" :key="round.index" class="card p-4">
      <h2 class="mb-2 text-lg font-semibold">
        Runde {{ round.index }}
        <span v-if="!round.open" class="text-sm font-normal text-stone-500">– öffnet {{ round.opensAt ? 'um ' + formatTime(round.opensAt, session.event?.timezone ?? 'Europe/Vienna') : 'später' }}</span>
      </h2>
      <div v-for="q in round.questions" :key="q.id" class="mb-4 last:mb-0">
        <p class="font-semibold">{{ q.prompt }}</p>
        <p v-if="!round.open && !q.submitted" class="text-sm text-stone-500">Noch gesperrt.</p>
        <p v-else-if="!q.targets?.length" class="text-sm text-stone-500">Du bist für diese Frage nicht eingeteilt.</p>

        <div v-else-if="!q.submitted" class="mt-2 space-y-3">
          <div v-for="t in q.targets" :key="t.assignmentId">
            <div class="mb-1 text-sm">Was hat <strong>{{ t.name }}</strong> geantwortet?</div>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="o in q.options"
                :key="o.id"
                class="rounded border px-2 py-1 text-left text-sm"
                :class="picks[t.assignmentId] === o.id ? 'border-amber-500 bg-amber-100 font-semibold' : 'border-stone-200 hover:bg-amber-50'"
                @click="picks[t.assignmentId] = o.id"
              >
                {{ o.label }}
              </button>
            </div>
          </div>
          <button :disabled="!ready(q) || busy === q.id" class="btn" @click="submit(q)">
            Tipps abgeben
          </button>
        </div>

        <div v-else class="mt-2">
          <p v-if="lastReward?.questionId === q.id" class="mb-1 font-semibold text-green-700">
            {{ lastReward.correct }} von 3 richtig – +{{ lastReward.coins }} Coins
          </p>
          <ul class="space-y-1 text-sm">
            <li v-for="t in q.targets" :key="t.assignmentId">
              {{ t.correct ? '✅' : '❌' }} <strong>{{ t.name }}</strong>: {{ label(q, t.actual) }}
              <span v-if="!t.correct" class="text-stone-500">(dein Tipp: {{ label(q, t.guess) }})</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </main>
</template>
