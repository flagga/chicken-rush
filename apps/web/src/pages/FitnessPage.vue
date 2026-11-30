<script setup lang="ts">
import { ATTRIBUTE_IDS, attributeCap, trainingPrice, type AttributeId } from '@chicken-rush/protocol';
import { computed, onMounted, ref } from 'vue';
import ChickenImg from '../components/ChickenImg.vue';
import CornIcon from '../components/CornIcon.vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig } from '../game/data';
import { appearanceOf, loadout, refreshLoadout, refundLevel, statsOf, upgrade } from '../loadout';
import { refreshMe } from '../session';
import { hasArt } from '../story/art';
import { sayOnce } from '../story/say';

/**
 * The fitness barn (docs/UX_PLAN.md §4): a running wheel (speed), a trampoline (jump) and wing dumbbells (wing power).
 * Ten notches each; one click and your chicken trains on the machine.
 */
const MACHINES: Record<AttributeId, { art: string; icon: string; effect: string; pose: 'run' | 'celebrate' | 'idle' }> = {
  speed: { art: 'hub/gym_wheel', icon: '🎡', effect: 'schneller laufen', pose: 'run' },
  jump: { art: 'hub/gym_trampoline', icon: '🤸', effect: 'höher springen', pose: 'celebrate' },
  wings: { art: 'hub/gym_dumbbells', icon: '🏋️', effect: 'weiter & öfter flattern', pose: 'celebrate' },
};
onMounted(async () => {
  await refreshLoadout();
  sayOnce('gym');
});
const s = computed(() => loadout.state);
const stats = computed(() => (s.value ? statsOf(s.value) : null));
const levels = gameConfig.training.levelPrices.length;
const per = Math.round(gameConfig.training.bonusPerLevel * 100);
const label = (id: AttributeId) => gameConfig.attributes.list.find((a) => a.id === id)!.label;
const price = (id: AttributeId, level: number) => trainingPrice(gameConfig, id, level);
/** The next level would not help any more: training + equipment reached the attribute's cap. */
const capped = (id: AttributeId) => !!stats.value && stats.value.bonuses[id].raw + gameConfig.training.bonusPerLevel > attributeCap(gameConfig, id) + 1e-9;
const training = ref<AttributeId | null>(null);

async function train(id: AttributeId) {
  if (await upgrade(id)) {
    training.value = id;
    setTimeout(() => (training.value = null), 900);
    await refreshMe();
  }
}
async function refund(id: AttributeId) {
  if (await refundLevel(id)) await refreshMe();
}
</script>

<template>
  <main v-if="s && stats" class="mx-auto grid max-w-7xl items-start gap-6 p-6 lg:grid-cols-[1fr_20rem]">
    <div>
      <h1 class="place-title mb-4">🏋️ Fitness-Scheune</h1>
      <p v-if="s.locked" class="mb-3 rounded-xl bg-stone-200 p-3">🔒 {{ s.locked }}</p>
      <p v-if="loadout.error" class="mb-3 rounded-xl bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>
      <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <section v-for="id in ATTRIBUTE_IDS" :key="id" class="machine card flex flex-col items-center p-4" :class="{ active: training === id }">
          <h2 class="text-xl font-semibold">{{ label(id) }}</h2>
          <div class="text-sm text-stone-600">{{ MACHINES[id].effect }}</div>
          <div class="machine-stage relative my-3 flex h-44 w-full items-end justify-center" :data-machine="hasArt(MACHINES[id].art) ? id : undefined">
            <img v-if="hasArt(MACHINES[id].art)" :src="`/art/${MACHINES[id].art}.png`" alt="" class="machine-art absolute inset-x-0 bottom-0 mx-auto size-40 max-w-full object-contain object-bottom" />
            <span v-else class="machine-icon">{{ MACHINES[id].icon }}</span>
            <ChickenImg :look="appearanceOf(s)" :pose="training === id ? MACHINES[id].pose : 'idle'" class="rider relative size-24" :class="{ 'train-bounce': training === id }" />
            <span v-if="training === id" class="spark pop-in">+{{ per }} %</span>
          </div>
          <!-- Ten notches: trained levels filled. -->
          <div class="mb-3 flex w-full gap-1">
            <span v-for="l in levels" :key="l" class="notch" :class="{ on: l <= s.training[id] }" />
          </div>
          <div v-if="capped(id) && s.training[id] < levels" class="mb-2 rounded-full bg-amber-200 px-3 text-sm font-semibold">🎀 Mehr geht nicht</div>
          <button v-if="s.training[id] < levels" :disabled="!!s.locked || loadout.busy || s.coins < price(id, s.training[id] + 1) || capped(id)" class="btn w-full" @click="train(id)">
            Trainieren · <CornIcon /> {{ price(id, s.training[id] + 1) }}
          </button>
          <span v-else class="font-semibold text-green-700">🏆 Voll trainiert</span>
          <button v-if="s.training[id] > 0" :disabled="!!s.locked || loadout.busy" class="mt-2 text-sm text-stone-500 underline-offset-2 hover:underline" @click="refund(id)">↩ letzte Stufe zurück (+{{ price(id, s.training[id]) }})</button>
        </section>
      </div>
    </div>
    <aside class="sticky top-4"><StatsPanel :stats="stats" /></aside>
  </main>
</template>

<style scoped>
.machine.active {
  box-shadow: 0 3px 0 var(--color-ink), 0 0 0 4px #ffc83d;
}
.machine-stage[data-machine="speed"] .rider {
  bottom: 30px;
}
.machine-stage[data-machine="jump"] .rider {
  bottom: 62px;
}
.machine-stage[data-machine="wings"] .machine-art {
  width: min(60%, 8rem);
  left: auto;
  right: 0;
}
.machine-stage[data-machine="wings"] .rider {
  right: min(23%, 3.125rem);
}
.machine-icon {
  position: absolute;
  bottom: 0;
  font-size: 7rem;
  line-height: 1;
  opacity: 0.85;
}
.notch {
  flex: 1;
  height: 0.9rem;
  border: 2px solid var(--color-ink);
  border-radius: 0.3rem;
  background: #eee3cf;
}
.notch.on {
  background: linear-gradient(#ffd54f, #f0a400);
}
.train-bounce {
  animation: train 0.3s ease-in-out 3;
}
@keyframes train {
  50% { transform: translateY(-14px) scale(1.04, 0.96); }
}
.spark {
  position: absolute;
  top: 0;
  right: 0.5rem;
  font-size: 1.4rem;
  font-weight: 700;
  color: #2e7d32;
}
</style>
