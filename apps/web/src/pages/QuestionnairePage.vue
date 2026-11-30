<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { sfx } from '../audio';
import ChickenImg from '../components/ChickenImg.vue';
import { refreshMe, session } from '../session';
import { sayOnce } from '../story/say';

/**
 * The stall book (docs/UX_PLAN.md §4): every chicken writes itself in. One question per double page, the answer as a
 * card, the page turns; bookmarks show the progress. The wax seal at the end submits (answers are final then).
 */
interface Q { id: number; position: number; prompt: string; options: Array<{ id: number; label: string }>; answer: number | null }

const router = useRouter();
const questions = ref<Q[]>([]);
const submitted = ref(false);
const answers = reactive<Record<number, number>>({});
const page = ref(0);
const turning = ref(false);
const sealing = ref(false);
const error = ref('');
const done = computed(() => questions.value.filter((q) => answers[q.id]).length);
const q = computed(() => questions.value[page.value]);
const atSeal = computed(() => page.value >= questions.value.length);

onMounted(async () => {
  const r = await api<{ submitted: boolean; questions: Q[] }>('/questionnaire');
  questions.value = r.questions;
  submitted.value = r.submitted;
  for (const x of r.questions) if (x.answer) answers[x.id] = x.answer;
  // Continue where you left off.
  const first = r.questions.findIndex((x) => !answers[x.id]);
  page.value = r.submitted ? 0 : first < 0 ? r.questions.length : first;
  sayOnce('book');
});

function turn(to: number) {
  if (to === page.value || to < 0 || to > questions.value.length) return;
  turning.value = true;
  sfx('ui_click', { volume: 0.35, rate: 0.7 });
  setTimeout(() => {
    page.value = to;
    turning.value = false;
  }, 260);
}

function pick(optionId: number) {
  if (submitted.value || !q.value) return;
  answers[q.value.id] = optionId;
  sfx('bok_happy', { volume: 0.35, rate: 1.4 });
  setTimeout(() => turn(page.value + 1), 250);
}

async function seal() {
  if (done.value < questions.value.length || sealing.value) return;
  sealing.value = true;
  error.value = '';
  try {
    await api('/questionnaire', { method: 'POST', body: { answers: questions.value.map((x) => ({ questionId: x.id, optionId: answers[x.id] })) } });
    sfx('land_hard', { volume: 0.6 });
    submitted.value = true;
    await refreshMe();
    sayOnce('sealed');
    setTimeout(() => void router.push('/'), 2200);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    sealing.value = false;
  }
}
</script>

<template>
  <main v-if="questions.length" class="mx-auto max-w-5xl p-6">
    <h1 class="place-title mb-4">📖 Stallbuch</h1>
    <!-- Bookmarks: one per question, filled when answered; click to turn there. -->
    <div class="mb-[-6px] flex gap-1.5 pl-10">
      <button
        v-for="(x, i) in questions"
        :key="x.id"
        class="bookmark"
        :class="{ filled: !!answers[x.id], here: i === page }"
        :title="`Seite ${i + 1}`"
        @click="turn(i)"
      />
      <button class="bookmark seal-mark" :class="{ here: atSeal }" title="Siegel" @click="turn(questions.length)" />
    </div>
    <div class="book" :class="{ turning }">
      <div class="page left">
        <template v-if="q">
          <div class="text-sm font-semibold text-ink-soft">Seite {{ page + 1 }} von {{ questions.length }}</div>
          <p class="mt-3 text-3xl leading-tight font-semibold">{{ q.prompt }}</p>
          <ChickenImg v-if="session.me" :look="session.me.chicken" class="mx-auto mt-6 h-40 w-40" />
        </template>
        <template v-else>
          <p class="text-3xl leading-tight font-semibold">{{ submitted ? 'Versiegelt!' : 'Fertig eingetragen?' }}</p>
          <p class="mt-3 text-lg text-stone-600">{{ submitted ? 'Deine Seite im Stallbuch ist zu. Jetzt dürfen die anderen raten …' : 'Drück das Siegel. Danach bleibt alles so, wie es ist.' }}</p>
          <ChickenImg v-if="session.me" :look="session.me.chicken" pose="celebrate" class="mx-auto mt-4 h-40 w-40" />
        </template>
      </div>
      <div class="page right">
        <div v-if="q" class="grid h-full grid-cols-1 content-center gap-3">
          <button
            v-for="o in q.options"
            :key="o.id"
            :disabled="submitted"
            class="answer"
            :class="{ chosen: answers[q.id] === o.id }"
            @click="pick(o.id)"
          >
            {{ o.label }}
          </button>
        </div>
        <div v-else class="flex h-full flex-col items-center justify-center gap-4">
          <button class="wax-seal" :class="{ pressed: submitted || sealing, ready: done === questions.length }" :disabled="submitted || done < questions.length" @click="seal">
            <span>🐾</span>
          </button>
          <p v-if="!submitted && done < questions.length" class="text-stone-500">Noch {{ questions.length - done }} {{ questions.length - done === 1 ? 'Seite' : 'Seiten' }} offen</p>
          <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
        </div>
      </div>
    </div>
    <div class="mt-4 flex justify-between">
      <button class="btn-ghost" :disabled="page === 0" @click="turn(page - 1)">◀ zurückblättern</button>
      <button class="btn-ghost" :disabled="atSeal || (!submitted && !answers[q?.id ?? -1])" @click="turn(page + 1)">weiterblättern ▶</button>
    </div>
  </main>
</template>

<style scoped>
.book {
  display: grid;
  grid-template-columns: 1fr 1fr;
  min-height: 26rem;
  border: 4px solid var(--color-ink);
  border-radius: 1rem 1rem 1.25rem 1.25rem;
  background: #8a4b22;
  padding: 0.6rem;
  box-shadow: 0 6px 0 var(--color-ink);
  perspective: 1600px;
}
.page {
  padding: 1.75rem 2rem;
  background: linear-gradient(90deg, #fffaf0, #fbf0d9);
}
.page.left {
  border-radius: 0.6rem 0 0 0.6rem;
  box-shadow: inset -18px 0 24px -14px rgb(0 0 0 / 0.28);
}
.page.right {
  border-radius: 0 0.6rem 0.6rem 0;
  background: linear-gradient(90deg, #fbf0d9, #fffaf0);
  box-shadow: inset 18px 0 24px -14px rgb(0 0 0 / 0.28);
  transform-origin: left center;
  transition: transform 0.26s ease-in;
}
.turning .page.right {
  transform: rotateY(-75deg);
}
.answer {
  border: 2px solid var(--color-ink);
  border-radius: 0.9rem;
  background: #fff;
  padding: 0.8rem 1rem;
  font-size: 1.25rem;
  text-align: left;
  box-shadow: 0 3px 0 var(--color-ink);
  transition: transform 0.1s;
}
.answer:hover:not(:disabled) {
  transform: translateX(4px) rotate(-0.5deg);
  background: #fff7dc;
}
.answer.chosen {
  background: #ffe27a;
  font-weight: 600;
}
.bookmark {
  width: 1.1rem;
  height: 2.2rem;
  background: #e7d9be;
  border: 2px solid var(--color-ink);
  border-bottom: 0;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
  transition: transform 0.15s;
}
.bookmark.filled {
  background: #e8650f;
}
.bookmark.here {
  transform: translateY(-6px);
}
.bookmark.seal-mark {
  background: #c62828;
}
.wax-seal {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 9rem;
  height: 9rem;
  border-radius: 46% 54% 50% 50% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 35% 30%, #ef5350, #b71c1c 70%);
  box-shadow: 0 6px 0 #6d1010, inset 0 -6px 0 rgb(0 0 0 / 0.2);
  font-size: 4rem;
  filter: saturate(0.4) brightness(0.9);
  transition: transform 0.15s;
}
.wax-seal.ready {
  filter: none;
  animation: seal-pulse 1.2s ease-in-out infinite;
}
.wax-seal.pressed {
  filter: none;
  animation: seal-stamp 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both;
}
@keyframes seal-pulse {
  50% { transform: scale(1.06); }
}
@keyframes seal-stamp {
  0% { transform: scale(1.6) rotate(-12deg); opacity: 0.4; }
  100% { transform: scale(1) rotate(0); opacity: 1; }
}
</style>
