<script setup lang="ts">
import type { EffectiveStats } from '@chicken-rush/game-core';
import { ATTRIBUTE_IDS, attributeCap } from '@chicken-rush/protocol';
import { gameConfig } from '../game/data';

defineProps<{ stats: EffectiveStats }>();
const label = (id: string) => gameConfig.attributes.list.find((a) => a.id === id)!.label;
const pct = (n: number) => `+${Math.round(n * 100)} %`;
const value = (s: EffectiveStats, id: string) =>
  id === 'speed'
    ? `${Math.round(s.speed)} px/s`
    : id === 'jump'
      ? `${Math.round(s.jumpHeight)} px`
      : `Flügelschlag ${Math.round(gameConfig.combat.flap.range * s.wingPower)} px weit, alle ${(gameConfig.combat.flap.cooldown / s.wingPower).toFixed(1)} s`;
</script>

<template>
  <div class="card p-3 text-sm tabular-nums">
    <h2 class="mb-2 font-semibold">Dein Huhn</h2>
    <div v-for="id in ATTRIBUTE_IDS" :key="id" class="mb-1">
      <div class="flex justify-between">
        <span>{{ label(id) }}</span>
        <span :class="stats.bonuses[id].raw > stats.bonuses[id].effective ? 'text-red-600' : ''">
          {{ pct(stats.bonuses[id].effective) }}<template v-if="stats.bonuses[id].raw > stats.bonuses[id].effective"> (roh {{ pct(stats.bonuses[id].raw) }}, Grenze erreicht)</template>
        </span>
      </div>
      <div class="h-2 rounded bg-stone-200"><div class="h-2 rounded bg-amber-500" :style="{ width: `${(stats.bonuses[id].effective / attributeCap(gameConfig, id)) * 100}%` }" /></div>
      <div class="text-xs text-stone-500">{{ value(stats, id) }}</div>
    </div>
    <div v-if="stats.airJumps" class="mt-2">🦸 Doppelsprung</div>
    <div v-if="stats.glide">🪽 Kann gleiten</div>
    <div v-if="stats.iceGrip">🧲 Rutscht nicht auf Eis</div>
    <div v-if="stats.absorbHits">🥚 Helm fängt den ersten Treffer ab</div>
  </div>
</template>
