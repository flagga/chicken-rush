<script setup lang="ts">
import { phaserConfig } from '../game/view';
import Phaser from 'phaser';
import { onMounted, onUnmounted, ref } from 'vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig, trainingLevel } from '../game/data';
import { TrainingScene } from '../game/TrainingScene';
import { appearanceOf, asLoadout, loadout, refreshLoadout, statsOf } from '../loadout';
import { sayOnce } from '../story/say';

const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;

onMounted(async () => {
  await refreshLoadout();
  sayOnce('yard');
  const s = loadout.state!;
  const inventory = Object.fromEntries(s.inventory.filter((i) => gameConfig.specialItems.some((x) => x.id === i.itemId)).map((i) => [i.itemId, i.quantity]));
  game = new Phaser.Game(phaserConfig(host.value!));
  game.scene.add('training', TrainingScene, true, { setup: { config: gameConfig, level: trainingLevel, loadout: asLoadout(s), inventory, appearance: appearanceOf(s) } });
});
onUnmounted(() => game?.destroy(true));
</script>

<template>
  <main class="flex gap-4 p-4">
    <section class="min-w-0 flex-1">
      <h1 class="place-title mb-2">🌾 Übungshof</h1>
      <div ref="host" class="aspect-video max-h-[calc(100vh-11rem)] w-full overflow-hidden rounded-2xl border-4 border-ink bg-sky-100 shadow-[0_5px_0_#3b2352]" />
    </section>
    <aside v-if="loadout.state" class="w-72 shrink-0 space-y-3 pt-12">
      <StatsPanel :stats="statsOf(loadout.state)" />
      <RouterLink to="/hofladen" class="block card card-link p-3">🧺 Zum Hofladen</RouterLink>
      <RouterLink to="/fitness-scheune" class="block card card-link p-3">🏋️ Zur Fitness-Scheune</RouterLink>
    </aside>
  </main>
</template>
