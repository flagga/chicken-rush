<script setup lang="ts">
import Phaser from 'phaser';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { api } from '../api';
import ChickenImg from '../components/ChickenImg.vue';
import { CrownScene } from '../game/story/CrownScene';
import { STAGE } from '../game/story/stage';
import { session } from '../session';
import { sayOnce } from '../story/say';

/**
 * The crowning (docs/UX_PLAN.md §4): a short ceremony — third and second hop onto the podium, a drum roll, the Golden
 * Chicken climbs into the Golden Nest — then the whole flock by place. Chickens still out on the track are "noch
 * unterwegs".
 */
interface Result { rank: number; name: string; chickenName: string; status: string; finishMs: number | null; deaths: number; hitsDealt: number; appearance: { color: string; hair: string; equipment: string[] } | null }

const host = ref<HTMLDivElement>();
const published = ref<boolean | null>(null);
const results = ref<Result[]>([]);
const done = ref(false);
let game: Phaser.Game | undefined;

const look = (r: Result) => r.appearance ?? { color: 'white', hair: 'comb', equipment: [] };
const finishers = computed(() => results.value.filter((r) => r.status === 'finished'));
const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);
const isMe = (r: Result) => r.name === session.me?.name;

onMounted(async () => {
  const r = await api<{ published: boolean; results?: Result[] }>('/results');
  published.value = r.published;
  results.value = r.results ?? [];
  if (!r.published) return;
  await nextTick();
  const podium = finishers.value.slice(0, 3).map((x) => ({ look: look(x), chickenName: x.chickenName, name: x.name }));
  const crowd = results.value.slice(3).map(look);
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: STAGE.width, height: STAGE.height, banner: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY } });
  game.events.once('crown-done', () => {
    done.value = true;
    sayOnce('crown');
  });
  game.scene.add('crown', CrownScene, true, { podium, crowd });
});
onUnmounted(() => game?.destroy(true));

function skip() {
  (game?.scene.getScene('crown') as CrownScene | undefined)?.skip();
}
</script>

<template>
  <main class="p-4">
    <div class="mx-auto w-[min(100%,calc((100vh-12rem)*16/9))]">
      <h1 class="place-title mb-3">👑 Die Krönung</h1>
      <p v-if="published === false" class="card p-6 text-center text-lg">{{ session.event?.state === 'finished' ? 'Gleich … die Krone wird noch poliert.' : 'Noch hat niemand das Goldene Nest erreicht. Erst kommt der große Lauf!' }}</p>
      <template v-else-if="published">
        <div class="relative">
          <div ref="host" class="aspect-video w-full overflow-hidden rounded-2xl border-4 border-ink shadow-[0_5px_0_#3b2352]" />
          <button v-if="!done" class="absolute top-3 right-3 rounded-full bg-black/40 px-4 py-1.5 text-white hover:bg-black/60" @click="skip">Überspringen ⏭</button>
        </div>
        <section v-if="done" class="pop-in mt-6">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-2xl font-bold">Der Hühnerhaufen</h2>
            <RouterLink to="/stallchronik" class="btn">📜 Zur Stallchronik</RouterLink>
          </div>
          <ol class="grid grid-cols-2 gap-2 lg:grid-cols-3">
            <li v-for="r in results" :key="r.name" class="card flex items-center gap-3 px-3 py-2" :class="{ 'glow-gold': r.status === 'finished' && r.rank === 1, '!bg-amber-100': isMe(r) }">
              <span class="w-10 text-center text-2xl font-bold">{{ r.status === 'finished' ? `${r.rank}.` : '🐾' }}</span>
              <ChickenImg :look="look(r)" :golden="r.status === 'finished' && r.rank === 1" class="h-16 w-16" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ r.chickenName }}</span>
                <span class="block truncate text-xs text-stone-500">{{ r.name }}</span>
              </span>
              <span class="text-right text-sm tabular-nums">
                <span class="block font-semibold">{{ r.status === 'finished' ? fmt(r.finishMs) : 'noch unterwegs' }}</span>
                <span class="block text-xs text-stone-500">🍳 {{ r.deaths }}× Rührei</span>
              </span>
            </li>
          </ol>
        </section>
      </template>
    </div>
  </main>
</template>
