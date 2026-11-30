<script setup lang="ts">
import { hasArt } from '../story/art';

/** The currency of the stall: corn (ui_corn.png once drawn, the corn emoji until then). */
// Bound, not a literal src: the file may not exist yet and must not be resolved at build time.
const CORN = '/art/ui/ui_corn.png';
</script>

<template>
  <img v-if="hasArt('ui/ui_corn')" :src="CORN" class="coin" alt="Körner" />
  <span v-else class="corn-emoji" aria-label="Körner">🌽</span>
</template>
