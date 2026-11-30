<script setup lang="ts">
import ChickenImg from './ChickenImg.vue';
import { hasArt } from '../story/art';
import { OMA_LOOK, type OmaPose } from '../story/oma';

/** Oma Gertrude's face: her drawn portraits (ui/oma_<pose>.png) or, until they exist, the game's old white hen. */
defineProps<{ pose: OmaPose; talking?: boolean }>();
</script>

<template>
  <div class="oma-portrait" :class="{ talking }">
    <span v-if="talking && pose === 'talk' && hasArt('ui/oma_talk_2f')" class="oma-frames" role="img" aria-label="Oma Gertrude" />
    <img v-else-if="hasArt(`ui/oma_${pose}`)" :src="`/art/ui/oma_${pose}.png`" alt="Oma Gertrude" />
    <ChickenImg v-else :look="OMA_LOOK" :flip="true" alt="Oma Gertrude" />
  </div>
</template>

<style scoped>
.oma-frames {
  display: block;
  width: 100%;
  height: 100%;
  background: url('/art/ui/oma_talk_2f.png') no-repeat left center / 200% 100%;
  animation: oma-frames 0.22s steps(1, end) infinite;
  filter: drop-shadow(0 3px 0 rgb(59 35 82 / 0.3));
}
@keyframes oma-frames {
  50% { background-position: 100% center; }
}
@media (prefers-reduced-motion: reduce) {
  .oma-frames { animation: none; }
}
</style>
