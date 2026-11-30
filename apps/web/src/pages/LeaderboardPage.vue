<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import type { CoopChicken } from '../api';
import ChickenImg from '../components/ChickenImg.vue';
import { refreshCoop, session } from '../session';
import { sayOnce } from '../story/say';

/**
 * The pecking order (docs/UX_PLAN.md §4): a tall ladder of perches. Whoever knows the stall best sits at the top;
 * a tie shares a perch. Only right guesses count; corn and equipment stay secret.
 */
const loaded = ref(false);
onMounted(async () => {
  await refreshCoop().catch(() => []);
  loaded.value = true;
  sayOnce('ladder');
  await nextTick();
  document.querySelector('.perch .me')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

const perches = computed(() => {
  const rows = new Map<number, CoopChicken[]>();
  for (const c of session.coop.filter((x) => x.rank !== null).sort((a, b) => a.rank! - b.rank! || a.chickenName.localeCompare(b.chickenName))) {
    const row = rows.get(c.rank!) ?? [];
    row.push(c);
    rows.set(c.rank!, row);
  }
  return [...rows.entries()].map(([rank, chickens]) => ({ rank, chickens, correct: chickens[0]!.correct }));
});
const ground = computed(() => session.coop.filter((c) => c.rank === null));
</script>

<template>
  <main class="mx-auto max-w-5xl p-6">
    <h1 class="place-title mb-1">🪜 Hackordnung</h1>
    <p class="mb-6 text-stone-600">Wer kennt den Stall am besten? Gezählt werden richtige Tipps in der Gackerecke.</p>
    <p v-if="loaded && !perches.length" class="card p-6 text-center text-lg text-stone-600">Noch sitzt niemand auf der Leiter. Sobald getratscht wird, geht’s hier hoch hinaus.</p>
    <div v-else class="ladder">
      <div v-for="p in perches" :key="p.rank" class="perch" :class="{ top: p.rank === 1 }">
        <div class="rank">
          <span class="text-3xl font-bold">{{ p.rank }}.</span>
          <span class="text-sm text-stone-600">{{ p.correct }} richtig</span>
          <span v-if="p.rank === 1" class="mt-1 rounded-full bg-amber-300 px-2 text-xs font-semibold">Oberhuhn</span>
        </div>
        <div class="flex flex-1 flex-wrap items-end gap-x-2">
          <div v-for="c in p.chickens" :key="c.id" class="flex w-28 flex-col items-center" :class="{ me: c.me }">
            <span v-if="c.me" class="you-arrow">▼</span>
            <span class="max-w-full truncate text-sm font-semibold" :class="{ 'text-amber-700': c.me }">{{ c.chickenName }}</span>
            <span class="max-w-full truncate text-xs text-stone-500">{{ c.name }}</span>
            <ChickenImg :look="c" :pose="p.rank === 1 ? 'celebrate' : 'idle'" class="-mb-2 h-24 w-24" />
          </div>
        </div>
      </div>
      <div v-if="ground.length" class="perch floor">
        <div class="rank"><span class="text-sm text-stone-600">noch nicht auf der Leiter</span></div>
        <div class="flex flex-1 flex-wrap items-end gap-x-2 opacity-70">
          <div v-for="c in ground" :key="c.id" class="flex w-24 flex-col items-center" :class="{ me: c.me }">
            <ChickenImg :look="c" class="h-20 w-20" />
            <span class="max-w-full truncate text-xs">{{ c.chickenName }}</span>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.ladder {
  position: relative;
  padding: 0 1rem;
  border-left: 14px solid #a0612b;
  border-right: 14px solid #a0612b;
  border-radius: 0.5rem;
  background: rgb(255 248 231 / 0.6);
}
.perch {
  display: flex;
  align-items: flex-end;
  gap: 1rem;
  padding: 0.75rem 1rem 20px;
  margin-inline: -1rem;
  background: url("/art/hub/perch.png") left bottom / auto 20px repeat-x;
  margin-bottom: 1.25rem;
}
.perch.top {
  filter: drop-shadow(0 4px 8px rgb(255 200 61 / 0.45));
}
.perch.floor {
  background-image: none;
  border-bottom: 2px solid #d8b878;
}
.rank {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 6rem;
  padding-bottom: 0.5rem;
}
.you-arrow {
  color: #ffc83d;
  font-size: 1.6rem;
  line-height: 1;
  -webkit-text-stroke: 2px var(--color-ink);
  animation: bob 0.8s ease-in-out infinite alternate;
}
@keyframes bob {
  to { transform: translateY(-5px); }
}
</style>
