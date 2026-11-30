<script setup lang="ts">
import ChickenImg from './ChickenImg.vue';
import { hasArt } from '../story/art';
import { OMA_LOOK, type OmaPose } from '../story/oma';

/** Oma Gertrude's face: her drawn portraits (ui/oma_<pose>.png) or, until they exist, the game's old white hen. */
defineProps<{ pose: OmaPose; talking?: boolean }>();
</script>

<template>
  <div class="oma-portrait" :class="{ talking }">
    <img v-if="hasArt(`ui/oma_${pose}`)" :src="`/art/ui/oma_${pose}.png`" alt="Oma Gertrude" />
    <ChickenImg v-else :look="OMA_LOOK" :flip="true" alt="Oma Gertrude" />
  </div>
</template>
