<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api } from '../api';
import { sfx } from '../audio';
import ChickenImg from '../components/ChickenImg.vue';
import OmaPortrait from '../components/OmaPortrait.vue';
import type { Appearance } from '../game/appearance';
import { passportPng } from '../story/passport';

/**
 * The stall chronicle (docs/UX_PLAN.md §4): Oma opens the stall book of the year and turns through the awards, one per
 * double page; the last page is your own, with your chicken passport to download.
 */
interface Who { name: string; chickenName: string; look: Appearance }
interface Award { id: string; emoji: string; title: string; text: string; winners: Who[] }
interface Mine extends Who {
  quizRank: number | null;
  correct: number;
  answered: number;
  place: number | null;
  finishMs: number | null;
  deaths: number | null;
  hitsDealt: number | null;
  knowsYouBest: Array<Who & { correct: number }>;
  titles: string[];
}

const published = ref<boolean | null>(null);
const awards = ref<Award[]>([]);
const me = ref<Mine | null>(null);
const page = ref(0);
const turning = ref(false);
const passport = ref('');

onMounted(async () => {
  const r = await api<{ published: boolean; awards?: Award[]; me?: Mine }>('/chronicle');
  published.value = r.published;
  awards.value = r.awards ?? [];
  me.value = r.me ?? null;
  if (r.published && awards.value.length === 0) void makePassport();
});

const pages = computed(() => awards.value.length + 1);
const award = computed(() => awards.value[page.value]);
const golden = computed(() => !!me.value?.titles.includes('Das Goldene Huhn'));
const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);

function turn(to: number) {
  if (to < 0 || to >= pages.value || to === page.value) return;
  turning.value = true;
  sfx('ui_click', { volume: 0.35, rate: 0.7 });
  setTimeout(() => {
    page.value = to;
    turning.value = false;
    if (to === pages.value - 1) void makePassport();
  }, 260);
}

async function makePassport() {
  const m = me.value;
  if (!m || passport.value) return;
  const lines = [
    m.place ? `🏁 Platz ${m.place} im großen Lauf (${fmt(m.finishMs)})` : m.deaths !== null ? '🏁 Beim großen Lauf dabei' : '🐣 Hat den Stall angefeuert',
    `🪜 ${m.correct} richtige Tipps${m.quizRank ? ` · Platz ${m.quizRank}` : ''}`,
    m.deaths !== null ? `🍳 ${m.deaths}× Rührei · 🥚 ${m.hitsDealt} Treffer` : '',
  ].filter(Boolean);
  passport.value = await passportPng({ look: m.look, chickenName: m.chickenName, name: m.name, title: m.titles[0] ?? (m.place ? `Platz ${m.place}` : 'Stallhuhn'), place: m.place, golden: golden.value, lines });
}
</script>

<template>
  <main class="mx-auto max-w-5xl p-6">
    <h1 class="place-title mb-4">📜 Stallchronik</h1>
    <p v-if="published === false" class="card p-6 text-center text-lg">Die Chronik wird nach dem großen Lauf aufgeschlagen.</p>
    <template v-else-if="published && me">
      <div class="mb-[-6px] flex gap-1.5 pl-10">
        <button v-for="n in pages" :key="n" class="bookmark" :aria-label="n === pages ? 'Deine Seite' : awards[n - 1]?.title" :aria-current="n - 1 === page ? 'page' : undefined" :class="{ filled: n - 1 < awards.length, here: n - 1 === page }" @click="turn(n - 1)" />
      </div>
      <div class="book" :class="{ turning }">
        <div class="page left flex flex-col items-center justify-center">
          <template v-if="award">
            <div class="text-6xl">{{ award.emoji }}</div>
            <div class="title-band mt-2" :class="{ gold: award.id === 'golden' }">{{ award.title }}</div>
            <div class="mt-4 flex flex-wrap justify-center gap-3">
              <div v-for="w in award.winners" :key="w.name" class="flex w-32 flex-col items-center">
                <ChickenImg :look="w.look" :golden="award.id === 'golden'" :pose="award.id === 'golden' ? 'celebrate' : 'idle'" class="h-32 w-32" />
                <span class="font-semibold">{{ w.chickenName }}</span>
                <span class="text-xs text-stone-500">{{ w.name }}</span>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="title-band" :class="{ gold: golden }">Deine Seite</div>
            <ChickenImg :look="me.look" :golden="golden" :pose="golden ? 'celebrate' : 'idle'" class="mt-3 h-40 w-40" />
            <div class="text-xl font-semibold">{{ me.chickenName }}</div>
            <div v-for="t in me.titles" :key="t" class="mt-1 rounded-full bg-amber-200 px-3 text-sm font-semibold">{{ t }}</div>
          </template>
        </div>
        <div class="page right flex flex-col justify-center gap-3">
          <p v-if="award" class="text-2xl leading-snug">{{ award.text }}</p>
          <template v-else>
            <p class="text-lg">🏁 {{ me.place ? `Platz ${me.place} im großen Lauf, ${fmt(me.finishMs)}` : me.deaths !== null ? 'Beim großen Lauf dabei – das Nest war diesmal zu weit.' : 'Beim großen Lauf nicht mitgelaufen.' }}</p>
            <p class="text-lg">🪜 {{ me.correct }} richtige Tipps<span v-if="me.quizRank"> · Platz {{ me.quizRank }} der Hackordnung</span></p>
            <p v-if="me.deaths !== null" class="text-lg">🍳 {{ me.deaths }}× Rührei · 🥚 {{ me.hitsDealt }} Treffer verteilt</p>
            <div v-if="me.knowsYouBest.length" class="flex flex-wrap items-center gap-2 text-lg">
              <span>💛 Kennt dich am besten:</span>
              <span v-for="k in me.knowsYouBest" :key="k.name" class="flex items-center gap-1 font-semibold"><ChickenImg :look="k.look" class="h-10 w-10" />{{ k.chickenName }}</span>
            </div>
            <div v-if="passport" class="mt-2">
              <img :src="passport" alt="Dein Hühnerpass" class="w-full rounded-xl border-2 border-ink" />
              <a :href="passport" :download="`huehnerpass-${me.chickenName}.png`" class="btn mt-2">⬇ Hühnerpass speichern</a>
            </div>
          </template>
        </div>
      </div>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button class="btn-ghost" :disabled="page === 0" @click="turn(page - 1)">◀ zurückblättern</button>
        <OmaPortrait pose="happy" class="h-20 w-20" />
        <button class="btn-ghost" :disabled="page >= pages - 1" @click="turn(page + 1)">weiterblättern ▶</button>
      </div>
    </template>
  </main>
</template>

<style scoped>
.book {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-height: 28rem;
  background: url("/art/ui/ui_book_spread.png") center / 100% 100% no-repeat;
  padding: 5% 4%;
  perspective: 1600px;
}
.page {
  min-width: 0;
  padding: 1rem clamp(0.75rem, 3vw, 2rem);
  overflow-wrap: anywhere;
}
.page.right {
  transform-origin: left center;
  transition: transform 0.26s ease-in;
}
@media (max-width: 38rem) {
  .book {
    grid-template-columns: 1fr;
    border: 3px solid var(--color-ink);
    border-radius: 1rem;
    background: #fff4dc;
  }
}
.turning .page.right {
  transform: rotateY(-75deg);
}
.title-band {
  display: grid;
  place-items: center;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.55rem 15%;
  background: url("/art/ui/ui_banner_title.png") center / 100% 100% no-repeat;
  color: var(--color-ink);
  font-size: clamp(1rem, 2.4vw, 1.55rem);
  line-height: 1.15;
  font-weight: 700;
  text-align: center;
}
.title-band.gold {
  filter: drop-shadow(0 2px 5px #ffc83d);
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
  background: #ffc83d;
}
.bookmark.here {
  transform: translateY(-6px);
}
</style>
