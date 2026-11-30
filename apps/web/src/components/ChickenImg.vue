<script setup lang="ts">
import { ref, watchEffect } from 'vue';
import type { Appearance } from '../game/appearance';
import { portrait, type PortraitOpts } from '../game/portrait';

/** A chicken as a picture on the pages (drawn by the game's own renderer, see game/portrait.ts). */
const props = defineProps<{ look: { color: string; hair: string; equipment?: string[] }; pose?: PortraitOpts['pose']; golden?: boolean; flip?: boolean; alt?: string }>();
const src = ref('');
watchEffect(() => {
  const look: Appearance = { color: props.look.color, hair: props.look.hair, equipment: props.look.equipment ?? [] };
  void portrait(look, { pose: props.pose, golden: props.golden, flip: props.flip }).then((url) => (src.value = url));
});
</script>

<template>
  <img v-if="src" :src="src" :alt="alt ?? ''" draggable="false" class="select-none" />
  <span v-else class="inline-block aspect-square" />
</template>
