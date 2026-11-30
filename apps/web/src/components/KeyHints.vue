<script setup lang="ts">
import { gameConfig } from '../game/data';

/** The controls as pictures (key caps from the HUD art and the item icons), no sentences. */
const items = gameConfig.specialItems.map((s) => s.id);
</script>

<template>
  <div class="flex flex-wrap items-end gap-4">
    <div class="key-group"><span class="key">A</span><span class="key">D</span><span class="under">← →</span></div>
    <div class="key-group"><span class="key wide" /><span class="under">↑</span></div>
    <div class="key-group"><span class="key">F</span><img src="/art/icons/icon_power_flap.png" alt="Flügelschlag" class="under-icon" /></div>
    <div class="key-group">
      <span v-for="(id, i) in items" :key="id" class="flex flex-col items-center">
        <span class="key">{{ i + 1 }}</span>
        <img :src="`/art/icons/icon_${id}.png`" :alt="id" class="under-icon" />
      </span>
    </div>
  </div>
</template>

<style scoped>
.key-group {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.25rem;
  max-width: 22rem;
  position: relative;
}
.key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  border: 10px solid transparent;
  border-image: url('/art/ui/ui_key_cap.png') 24 fill / 10px stretch;
  font-weight: 700;
  color: var(--color-ink);
}
.key.wide {
  width: 7rem;
  border-image-source: url('/art/ui/ui_key_wide.png');
}
.under {
  width: 100%;
  text-align: center;
  font-size: 1.2rem;
  font-weight: 700;
}
.under-icon {
  display: block;
  width: 1.8rem;
  height: 1.8rem;
  margin: 0.1rem auto 0;
}
</style>
