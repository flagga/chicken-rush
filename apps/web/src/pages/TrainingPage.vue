<script setup lang="ts">
import Phaser from 'phaser';
import { onMounted, onUnmounted, ref } from 'vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig, testTrack } from '../game/data';
import { TrainingScene } from '../game/TrainingScene';
import { appearanceOf, asLoadout, loadout, refreshLoadout, statsOf } from '../loadout';

const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;

onMounted(async () => {
  await refreshLoadout();
  const s = loadout.state!;
  const inventory = Object.fromEntries(s.inventory.filter((i) => gameConfig.specialItems.some((x) => x.id === i.itemId)).map((i) => [i.itemId, i.quantity]));
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host.value,
    width: 960,
    height: 540,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    disableContextMenu: true,
  });
  game.scene.add('training', TrainingScene, true, { setup: { config: gameConfig, level: testTrack, loadout: asLoadout(s), inventory, appearance: appearanceOf(s) } });
});
onUnmounted(() => game?.destroy(true));
</script>

<template>
  <main class="flex flex-col gap-4 p-4 lg:flex-row">
    <section class="min-w-0 flex-1">
      <h1 class="mb-2 text-2xl font-bold">Training</h1>
      <div ref="host" class="aspect-video max-h-[calc(100vh-8rem)] w-full overflow-hidden rounded border border-amber-300 bg-sky-100" />
      <p class="mt-2 text-sm text-stone-600">
        A/D ←/→ laufen · Leertaste springen (halten = höher, mit Fächerschweif gleiten) · Shift sprinten · F Flügelschlag · 1–9 Items · R Neustart.
        Gleiche Physik wie im Rennen, eigene Übungsstrecke, graue Dummies zum Üben. Nichts wird verbraucht, es gibt keine Coins.
      </p>
    </section>
    <aside v-if="loadout.state" class="w-full shrink-0 space-y-3 lg:w-72">
      <StatsPanel :stats="statsOf(loadout.state)" />
      <RouterLink to="/shop" class="block rounded border border-amber-300 bg-white p-3 text-sm hover:bg-amber-50">🛒 Ausrüstung ändern</RouterLink>
    </aside>
  </main>
</template>
