<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { api, formatTime } from '../api';
import { sfx } from '../audio';
import ChickenImg from '../components/ChickenImg.vue';
import CornIcon from '../components/CornIcon.vue';
import { gameConfig } from '../game/data';
import { refreshCoop, refreshMe, session } from '../session';
import { sayOnce } from '../story/say';
import { typewriter } from '../story/typewriter';

/**
 * The gossip corner (docs/UX_PLAN.md §4): the three stall mates you are to size up sit on the bench as their own
 * chickens, a thought bubble with the four answers over each. After handing in, they say what they really wrote, one
 * after another; every right guess makes corn fly into your counter.
 */
interface Target { assignmentId: number; playerId: number; name: string; guess?: number; actual?: number; correct?: boolean }
interface Question { id: number; prompt: string; options: Array<{ id: number; label: string }>; submitted: boolean; targets?: Target[]; correctCount?: number }
interface Round { index: number; opensAt: string | null; open: boolean; questions: Question[] }

const rounds = ref<Round[]>([]);
const chosen = ref<number | null>(null);
const picks = reactive<Record<number, number>>({});
const busy = ref<number | null>(null);
const error = ref('');
/** Question being revealed: how many chickens have spoken, what each says so far, the corn won. */
const reveal = reactive<Record<number, { spoken: number; said: Record<number, string>; bonus: number }>>({});
const tz = computed(() => session.event?.timezone ?? 'Europe/Vienna');
const per = gameConfig.economy.rewardPerCorrectGuess;

async function load() {
  rounds.value = (await api<{ rounds: Round[] }>('/quiz')).rounds;
  session.newRound = null;
  if (chosen.value === null) {
    const todo = rounds.value.find((r) => r.open && r.questions.some((q) => !q.submitted && q.targets?.length));
    chosen.value = (todo ?? [...rounds.value].reverse().find((r) => r.open) ?? rounds.value[0])?.index ?? null;
  }
}

onMounted(async () => {
  await Promise.all([load(), refreshCoop().catch(() => [])]);
  sayOnce('gossip');
});

const round = computed(() => rounds.value.find((r) => r.index === chosen.value));
const look = (id: number) => {
  const c = session.coop.find((x) => x.id === id);
  return { look: c ? { color: c.color, hair: c.hair } : { color: 'white', hair: 'comb' }, chickenName: c?.chickenName };
};
const label = (q: Question, id?: number) => q.options.find((o) => o.id === id)?.label ?? '–';
const ready = (q: Question) => (q.targets ?? []).every((t) => picks[t.assignmentId]);
const roundState = (r: Round) => (!r.open ? 'locked' : r.questions.every((q) => q.submitted || !q.targets?.length) ? 'done' : 'open');

async function submit(q: Question) {
  busy.value = q.id;
  error.value = '';
  const before = session.me?.coins ?? 0;
  try {
    const r = await api<{ correctCount: number; coinsEarned: number; balance: number; targets: Target[] }>(`/quiz/questions/${q.id}/submit`, {
      method: 'POST',
      body: { guesses: (q.targets ?? []).map((t) => ({ assignmentId: t.assignmentId, optionId: picks[t.assignmentId] })) },
    });
    q.submitted = true;
    q.targets = r.targets;
    q.correctCount = r.correctCount;
    reveal[q.id] = { spoken: 0, said: {}, bonus: Math.max(0, r.balance - before - r.coinsEarned) };
    // The reactive proxy, not the plain object: the template follows every word.
    const state = reveal[q.id]!;
    // One after another, each chicken says its real answer.
    r.targets.forEach((t, i) => {
      setTimeout(() => {
        state.spoken = i + 1;
        typewriter(label(q, t.actual), (s) => (state.said[t.assignmentId] = s), {
          pitch: 1.35,
          onDone: () => {
            sfx(t.correct ? 'quiz_correct' : 'quiz_wrong', { volume: 0.6 });
            if (t.correct) setTimeout(() => sfx('coins', { volume: 0.5 }), 200);
          },
        });
      }, 400 + i * 1500);
    });
    setTimeout(() => {
      void refreshMe();
      if (state.bonus) sfx('finish_fanfare', { volume: 0.5 });
      void load();
    }, 400 + r.targets.length * 1500 + 600);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}
</script>

<template>
  <main class="mx-auto max-w-6xl p-6">
    <h1 class="place-title mb-4">💬 Gackerecke</h1>
    <!-- The rounds as a timeline: done, open (glowing), still locked (opening time). -->
    <nav class="mb-5 flex flex-wrap gap-2">
      <button
        v-for="r in rounds"
        :key="r.index"
        class="place-chip border-2 !border-ink bg-white"
        :class="{ active: chosen === r.index, next: roundState(r) === 'open' && chosen !== r.index, closed: roundState(r) === 'locked' }"
        :disabled="roundState(r) === 'locked'"
        @click="chosen = r.index"
      >
        <span>{{ roundState(r) === 'done' ? '✅' : roundState(r) === 'open' ? '🐣' : '🔒' }}</span>
        <span>Runde {{ r.index }}</span>
        <span v-if="roundState(r) === 'locked'" class="text-xs font-normal">{{ r.opensAt ? formatTime(r.opensAt, tz) : 'später' }}</span>
      </button>
    </nav>
    <p v-if="error" class="mb-3 rounded-xl bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="!rounds.some((r) => r.open)" class="card p-6 text-center text-lg text-stone-600">Psst … noch wird nicht getratscht. Die erste Gackerrunde kommt bald.</p>

    <template v-if="round">
      <section v-for="q in round.questions" :key="q.id" class="gossip card mb-6 p-5">
        <h2 class="mb-4 text-2xl font-semibold">„{{ q.prompt }}“</h2>
        <p v-if="!q.targets?.length" class="text-stone-500">Bei dieser Frage tratschst du nicht mit.</p>
        <template v-else>
          <div class="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div v-for="(t, i) in q.targets" :key="t.assignmentId" class="flex flex-col items-center">
              <!-- Before handing in: a thought bubble with the answers. Afterwards: what the chicken really said. -->
              <div v-if="!q.submitted" class="thought mb-2 w-full">
                <button
                  v-for="o in q.options"
                  :key="o.id"
                  class="mb-1.5 block w-full rounded-lg border-2 px-2 py-1 text-left last:mb-0"
                  :class="picks[t.assignmentId] === o.id ? 'border-ink bg-amber-200 font-semibold' : 'border-transparent hover:bg-amber-50'"
                  @click="picks[t.assignmentId] = o.id"
                >
                  {{ o.label }}
                </button>
              </div>
              <div v-else class="said mb-2 flex min-h-24 w-full items-center justify-center text-center text-lg" :class="{ hidden: reveal[q.id] && reveal[q.id]!.spoken <= i }">
                <span>{{ reveal[q.id] ? (reveal[q.id]!.said[t.assignmentId] ?? '') : label(q, t.actual) }}</span>
              </div>
              <div class="relative">
                <ChickenImg :look="look(t.playerId).look" :flip="i === 2" :pose="q.submitted && t.correct && (!reveal[q.id] || reveal[q.id]!.spoken > i) ? 'celebrate' : 'idle'" class="h-36 w-36" />
                <span v-if="q.submitted && (!reveal[q.id] || reveal[q.id]!.spoken > i)" class="verdict pop-in">{{ t.correct ? '✅' : '❌' }}</span>
                <span v-if="q.submitted && t.correct && reveal[q.id] && reveal[q.id]!.spoken > i" class="corn-fly">+{{ per }} <CornIcon /></span>
              </div>
              <div class="bench -mt-3 w-40" />
              <div class="mt-1 font-semibold">{{ look(t.playerId).chickenName ?? t.name }}</div>
              <div class="text-xs text-stone-500">{{ t.name }}</div>
              <div v-if="q.submitted && !t.correct && t.guess" class="mt-1 text-xs text-stone-500">dein Tipp: {{ label(q, t.guess) }}</div>
            </div>
          </div>
          <div v-if="!q.submitted" class="mt-5 flex justify-center">
            <button :disabled="!ready(q) || busy === q.id" class="btn px-8 text-xl" @click="submit(q)">Tipps abgeben 🤫</button>
          </div>
          <p v-else-if="reveal[q.id]?.bonus && reveal[q.id]!.spoken >= (q.targets?.length ?? 0)" class="pop-in mt-4 text-center text-xl font-semibold text-green-700">Runde komplett! +{{ reveal[q.id]!.bonus }} <CornIcon /></p>
        </template>
      </section>
    </template>
  </main>
</template>

<style scoped>
.thought {
  position: relative;
  border: 12px solid transparent;
  border-image: url("/art/ui/ui_thought_bubble.png") 32 fill / 18px stretch;
  padding: 0.6rem;
}
.thought::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -1.3rem;
  width: 0.9rem;
  height: 0.9rem;
  border: 2px solid var(--color-ink);
  border-radius: 50%;
  background: #fffdfa;
  box-shadow: 0.6rem 0.7rem 0 -0.2rem #fffdfa, 0.6rem 0.7rem 0 0 var(--color-ink);
}
.said {
  position: relative;
  border: 10px solid transparent;
  border-image: url("/art/ui/ui_speech_bubble.png") 32 fill / 12px stretch;
  padding: 0.6rem 0.8rem;
  font-weight: 600;
}
.said.hidden {
  visibility: hidden;
}
.bench {
  height: 1.1rem;
  border-radius: 0.3rem;
  background: url("/art/hub/perch.png") center / auto 100% repeat-x;
}
.verdict {
  position: absolute;
  top: 0;
  right: -0.5rem;
  font-size: 2.2rem;
}
.corn-fly {
  position: absolute;
  top: 0.5rem;
  left: 50%;
  font-weight: 700;
  font-size: 1.3rem;
  color: #2e7d32;
  white-space: nowrap;
  animation: corn-fly 1.2s ease-out forwards;
}
@keyframes corn-fly {
  0% { transform: translate(-50%, 0) scale(0.6); opacity: 0; }
  20% { transform: translate(-50%, -20px) scale(1.2); opacity: 1; }
  100% { transform: translate(-50%, -90px) scale(1); opacity: 0; }
}
</style>
