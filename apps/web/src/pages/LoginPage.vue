<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { cluck, sfx } from '../audio';
import OmaPortrait from '../components/OmaPortrait.vue';
import { refreshMe, session } from '../session';
import { hasArt } from '../story/art';

/**
 * Choosing your name (docs/UX_PLAN.md §4): a nest full of eggs with names on them. Chickens already hatched leave an
 * empty shell. Your egg wobbles, one question, then the legend begins.
 */
const router = useRouter();
const open = ref(true);
const players = ref<Array<{ id: number; name: string; claimed: boolean }>>([]);
const filter = ref('');
const error = ref('');
const busy = ref(false);
const picked = ref<{ id: number; name: string } | null>(null);
const shown = computed(() => players.value.filter((p) => p.name.toLowerCase().includes(filter.value.trim().toLowerCase())));
const eggArt = (claimed: boolean) => (claimed ? 'ui/ui_egg_hatched' : 'ui/ui_egg');

onMounted(async () => {
  if (session.me) return void router.replace('/');
  const r = await api<{ open: boolean; players: typeof players.value }>('/roster');
  open.value = r.open;
  players.value = r.players;
});

function pick(p: { id: number; name: string; claimed: boolean }) {
  if (p.claimed) return void sfx('quiz_wrong', { volume: 0.4 });
  picked.value = p;
  cluck(0.6);
}

async function claim() {
  if (!picked.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api('/session/claim', { method: 'POST', body: { playerId: picked.value.id } });
    await refreshMe();
    await router.replace('/');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-5xl p-6">
    <div v-if="!open" class="mx-auto mt-16 flex max-w-lg flex-col items-center gap-4 text-center">
      <OmaPortrait pose="talk" class="h-40 w-40 opacity-80" />
      <p class="text-2xl font-semibold">Zzz … der Stall schläft noch.</p>
      <p class="text-stone-600">Komm später wieder, dann liegen die Eier bereit.</p>
    </div>
    <template v-else>
      <h1 class="place-title justify-center">🥚 Welches Ei bist du?</h1>
      <div class="mx-auto mt-4 mb-6 flex max-w-md items-center gap-2">
        <input v-model="filter" autofocus placeholder="Wie heißt du?" class="w-full rounded-xl border-2 border-ink bg-white px-4 py-2 text-lg shadow-[0_2px_0_#3b2352]" />
      </div>
      <p v-if="error" class="mx-auto mb-3 max-w-md rounded-xl bg-red-50 p-2 text-center text-sm text-red-700">{{ error }}</p>

      <section class="nest mx-auto grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-3 gap-y-5 px-8 pt-8 pb-12">
        <button
          v-for="p in shown"
          :key="p.id"
          class="group flex flex-col items-center gap-1"
          :class="p.claimed ? 'cursor-not-allowed' : ''"
          :title="p.claimed ? 'Hier ist schon jemand geschlüpft' : p.name"
          @click="pick(p)"
        >
          <span class="egg" :class="{ drawn: hasArt(eggArt(p.claimed)), hatched: p.claimed, chosen: picked?.id === p.id, wobble: picked?.id === p.id }">
            <img v-if="hasArt(eggArt(p.claimed))" class="egg-art" :src="`/art/${eggArt(p.claimed)}.png`" alt="" />
            <span v-if="!p.claimed" class="egg-name">{{ p.name }}</span>
          </span>
          <span v-if="p.claimed" class="text-sm text-stone-500 line-through decoration-stone-300">{{ p.name }}</span>
        </button>
      </section>

      <Transition name="oma">
        <div v-if="picked" class="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit items-center gap-4 card px-6 py-4 text-lg">
          <span>Bist du wirklich <strong>{{ picked.name }}</strong>?</span>
          <button class="btn" :disabled="busy" @click="claim">Ja, das bin ich!</button>
          <button class="btn-ghost" :disabled="busy" @click="picked = null">Nein</button>
        </div>
      </Transition>
    </template>
  </main>
</template>

<style scoped>
.nest {
  border-radius: 50% / 18%;
  background:
    repeating-linear-gradient(160deg, rgb(160 100 30 / 0.18) 0 3px, transparent 3px 11px),
    repeating-linear-gradient(20deg, rgb(160 100 30 / 0.14) 0 3px, transparent 3px 13px),
    radial-gradient(ellipse at 50% 40%, #f3cf86, #d9a24a);
  border: 3px solid #8a5a22;
  box-shadow: inset 0 -12px 0 rgb(122 69 32 / 0.25), 0 6px 0 #6d4318;
}
.egg {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 6.5rem;
  height: 8rem;
  border: 3px solid var(--color-ink);
  border-radius: 50% 50% 46% 46% / 60% 60% 40% 40%;
  background:
    radial-gradient(circle at 30% 30%, #fff 0 18%, transparent 19%),
    radial-gradient(circle at 70% 62%, rgb(214 160 90 / 0.35) 0 4%, transparent 5%),
    radial-gradient(circle at 38% 72%, rgb(214 160 90 / 0.3) 0 3%, transparent 4%),
    radial-gradient(circle at 62% 28%, rgb(214 160 90 / 0.3) 0 3%, transparent 4%),
    linear-gradient(#fffaf0, #f4e4c8);
  box-shadow: 0 4px 0 rgb(59 35 82 / 0.35);
  transition: transform 0.15s;
}
.group:hover .egg:not(.hatched) {
  transform: translateY(-4px) rotate(-3deg);
}
.egg.chosen {
  box-shadow: 0 0 0 4px #ffc83d, 0 4px 0 rgb(59 35 82 / 0.35);
}
.egg-name {
  position: relative;
  max-width: 4.6rem;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.1;
  text-align: center;
  overflow-wrap: anywhere;
  font-family: "Comic Sans MS", "Fredoka", cursive;
}
/* An empty shell: the top broken off along a zigzag. */
.egg.hatched {
  height: 4.6rem;
  margin-top: 3.4rem;
  border-top: 0;
  border-radius: 0 0 46% 46% / 0 0 70% 70%;
  clip-path: polygon(0 18%, 12% 0, 25% 20%, 38% 2%, 50% 22%, 62% 2%, 75% 20%, 88% 0, 100% 18%, 100% 100%, 0 100%);
  opacity: 0.75;
}
.egg.drawn {
  height: 8rem;
  margin-top: 0;
  border: none;
  background: none;
  box-shadow: none;
  clip-path: none;
}
.egg-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.egg.drawn.chosen .egg-art {
  filter: drop-shadow(0 0 4px #ffc83d);
}
</style>
