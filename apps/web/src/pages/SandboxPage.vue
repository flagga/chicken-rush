<script setup lang="ts">
import Phaser from 'phaser';
import { ATTRIBUTE_IDS, EQUIPMENT_SLOTS, type AttributeId, type EquipmentSlot } from '@chicken-rush/protocol';
import { computeEffectiveStats, type SimContext } from '@chicken-rush/game-core';
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { gameConfig, levels } from '../game/data';
import { TrackScene } from '../game/TrackScene';

/** Developer sandbox for M1: tune a build and feel its effect on the shared physics. Not the final training screen. */

const SLOT_LABELS: Record<EquipmentSlot, string> = { head: 'Helm', tail: 'Schwanzfedern', legs: 'Beine', glasses: 'Brille' };
const maxLevel = gameConfig.training.levelPrices.length;

const training = reactive(Object.fromEntries(ATTRIBUTE_IDS.map((a) => [a, 0])) as Record<AttributeId, number>);
const equipped = reactive(Object.fromEntries(EQUIPMENT_SLOTS.map((s) => [s, ''])) as Record<EquipmentSlot, string>);

const stats = computed(() =>
  computeEffectiveStats(gameConfig, { training: { ...training }, equipped: Object.values(equipped).filter(Boolean) }),
);
const label = (a: AttributeId) => gameConfig.attributes.list.find((x) => x.id === a)!.label;
const pct = (n: number) => `+${Math.round(n * 100)} %`;

const levelId = ref(new URLSearchParams(location.search).get('level') ?? 'stall');
const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;

function context(): SimContext {
  return { config: gameConfig, level: levels.get(levelId.value) ?? levels.values().next().value!, stats: stats.value };
}

onMounted(() => {
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host.value,
    width: 960,
    height: 540,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    disableContextMenu: true,
  });
  game.scene.add('track', TrackScene, true, { ctx: context() });
  // Dev aid for automated screenshots: lets a test place the chicken anywhere.
  if (import.meta.env.DEV) (window as unknown as { __game?: Phaser.Game }).__game = game;
});

watch(stats, () => (game?.scene.getScene('track') as TrackScene | null)?.setContext(context()));
// A different level needs a fresh scene (static art, camera bounds).
watch(levelId, (id) => {
  history.replaceState(null, '', `?level=${id}`);
  game?.scene.getScene('track')?.scene.restart({ ctx: context() });
});

onUnmounted(() => game?.destroy(true));
</script>

<template>
  <main class="flex flex-col gap-4 p-4 lg:flex-row">
    <section class="min-w-0 flex-1">
      <div ref="host" class="aspect-video max-h-[calc(100vh-8rem)] w-full overflow-hidden rounded border border-amber-300 bg-sky-100" />
      <p class="mt-2 text-sm text-stone-600">
        A/D oder ←/→ laufen · Leertaste springen · Shift sprinten · R Neustart · C Collider anzeigen
      </p>
    </section>

    <aside class="w-full shrink-0 space-y-4 lg:w-80">
      <label class="block rounded border border-amber-200 bg-white p-3 text-sm">
        <span class="font-semibold">Strecke</span>
        <select v-model="levelId" class="mt-1 w-full rounded border px-1">
          <option v-for="[id, l] in levels" :key="id" :value="id">{{ l.level.name }}</option>
        </select>
      </label>
      <div class="rounded border border-amber-200 bg-white p-3">
        <h2 class="mb-2 font-semibold">Training</h2>
        <div v-for="a in ATTRIBUTE_IDS" :key="a" class="mb-1 flex items-center justify-between gap-2 text-sm">
          <label :for="`t-${a}`" class="flex-1">{{ label(a) }}</label>
          <select :id="`t-${a}`" v-model.number="training[a]" class="rounded border px-1">
            <option v-for="l in maxLevel + 1" :key="l" :value="l - 1">Stufe {{ l - 1 }}</option>
          </select>
          <span class="w-28 text-right tabular-nums" :class="stats.bonuses[a].raw > stats.bonuses[a].effective ? 'text-red-600' : ''">
            {{ pct(stats.bonuses[a].effective) }}
            <template v-if="stats.bonuses[a].raw > stats.bonuses[a].effective"> (roh {{ pct(stats.bonuses[a].raw) }})</template>
          </span>
        </div>
      </div>

      <div class="rounded border border-amber-200 bg-white p-3">
        <h2 class="mb-2 font-semibold">Ausrüstung</h2>
        <div v-for="slot in EQUIPMENT_SLOTS" :key="slot" class="mb-1 flex items-center justify-between gap-2 text-sm">
          <label :for="`e-${slot}`" class="w-24 shrink-0">{{ SLOT_LABELS[slot] }}</label>
          <select :id="`e-${slot}`" v-model="equipped[slot]" class="w-0 min-w-0 flex-1 rounded border px-1">
            <option value="">–</option>
            <option v-for="item in gameConfig.equipment.filter((e) => e.slot === slot)" :key="item.id" :value="item.id">
              {{ item.name }} ({{ item.description }})
            </option>
          </select>
        </div>
      </div>

      <div class="rounded border border-amber-200 bg-white p-3 text-sm tabular-nums">
        <h2 class="mb-2 font-semibold">Effektive Werte</h2>
        <div>Geschwindigkeit {{ stats.speed.toFixed(0) }} px/s</div>
        <div>Sprunghöhe {{ stats.jumpHeight.toFixed(0) }} px</div>
        <div>Ausdauer {{ stats.stamina.toFixed(0) }} ({{ (stats.stamina / gameConfig.physics.sprintStaminaCostPerSecond).toFixed(1) }} s Sprint)</div>
        <div>Luftsprünge {{ stats.airJumps }}</div>
        <div v-if="stats.glide">Kann gleiten</div>
        <div v-if="stats.iceGrip">Rutscht nicht auf Eis</div>
      </div>
    </aside>
  </main>
</template>
