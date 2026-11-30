<script setup lang="ts">
import { ATTRIBUTE_IDS, type AttributeId } from '@chicken-rush/protocol';
import { computed, onMounted } from 'vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig } from '../game/data';
import { loadout, refreshLoadout, refundLevel, statsOf, upgrade } from '../loadout';

onMounted(refreshLoadout);
const s = computed(() => loadout.state);
const stats = computed(() => (s.value ? statsOf(s.value) : null));
const prices = gameConfig.training.levelPrices;
const per = Math.round(gameConfig.training.bonusPerLevel * 100);
const label = (id: AttributeId) => gameConfig.attributes.list.find((a) => a.id === id)!.label;
const spent = (level: number) => prices.slice(0, level).reduce((a, b) => a + b, 0);
/** A further level only helps until training + equipment reach the permanent cap. */
const wasted = (id: AttributeId) => !!stats.value && stats.value.bonuses[id].raw + gameConfig.training.bonusPerLevel > gameConfig.attributes.permanentCap + 1e-9;
</script>

<template>
  <main v-if="s && stats" class="mx-auto grid max-w-4xl gap-4 p-4 lg:grid-cols-[1fr_18rem]">
    <div class="space-y-4">
      <div class="flex items-baseline justify-between">
        <h1 class="text-2xl font-bold">Fitnessstudio</h1>
        <span class="text-xl font-bold tabular-nums"><img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ s.coins }}</span>
      </div>
      <p class="text-sm text-stone-600">
        Jede Stufe bringt +{{ per }} %, Training und Ausrüstung zusammen höchstens +{{ Math.round(gameConfig.attributes.permanentCap * 100) }} % pro Attribut.
        Die zuletzt gekaufte Stufe kannst du zum vollen Preis zurückgeben.
      </p>
      <p v-if="s.locked" class="rounded bg-stone-200 p-2 text-sm">🔒 {{ s.locked }}</p>
      <p v-if="loadout.error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>
      <section v-for="id in ATTRIBUTE_IDS" :key="id" class="card p-4">
        <div class="mb-2 flex items-baseline justify-between">
          <h2 class="text-lg font-semibold">{{ label(id) }}</h2>
          <span class="text-sm text-stone-600">Stufe {{ s.training[id] }} / {{ prices.length }} · investiert <img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ spent(s.training[id]) }}</span>
        </div>
        <div class="mb-3 flex gap-1">
          <div v-for="l in prices.length" :key="l" class="h-3 flex-1 rounded" :class="l <= s.training[id] ? 'bg-amber-500' : 'bg-stone-200'" />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="s.training[id] < prices.length"
            :disabled="!!s.locked || loadout.busy || s.coins < prices[s.training[id]]!"
            class="btn btn-sm"
            @click="upgrade(id)"
          >
            Stufe {{ s.training[id] + 1 }} trainieren · <img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ prices[s.training[id]] }}
          </button>
          <span v-else class="text-sm font-semibold text-green-700">Maximal trainiert</span>
          <button v-if="s.training[id] > 0" :disabled="!!s.locked || loadout.busy" class="btn-ghost text-sm disabled:opacity-40" @click="refundLevel(id)">
            Stufe {{ s.training[id] }} zurückgeben (+<img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ prices[s.training[id] - 1] }})
          </button>
          <span v-if="wasted(id) && s.training[id] < prices.length" class="text-xs text-red-600">⚠ Grenze schon erreicht – die nächste Stufe bringt mit deiner Ausrüstung nichts mehr.</span>
        </div>
      </section>
    </div>
    <aside><StatsPanel :stats="stats" /></aside>
  </main>
</template>
