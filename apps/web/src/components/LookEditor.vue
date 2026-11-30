<script setup lang="ts">
import { computed } from 'vue';
import ChickenImg from './ChickenImg.vue';
import { gameConfig } from '../game/data';

/** Feather colour (swatches), hairstyle (pictures of your chicken with it) and the chicken's name. */
const draft = defineModel<{ chickenName: string; color: string; hair: string }>({ required: true });
defineProps<{ disabled?: boolean; hairHidden?: boolean }>();
const c = gameConfig.cosmetics;
const hairs = computed(() => c.hairstyles.map((h) => ({ ...h, look: { color: draft.value.color, hair: h.id } })));
</script>

<template>
  <div class="space-y-4">
    <label class="block card p-4">
      <span class="text-sm font-semibold text-ink-soft">Wie heißt dein Huhn?</span>
      <input v-model="draft.chickenName" :disabled="disabled" :maxlength="c.maxChickenNameLength" class="mt-1 w-full rounded-xl border-2 border-ink px-3 py-2 text-xl" placeholder="z. B. Cluck Norris" />
    </label>
    <section class="card p-4">
      <h2 class="mb-2 text-sm font-semibold text-ink-soft">Federkleid</h2>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="col in c.colors"
          :key="col.id"
          :title="col.label"
          :disabled="disabled"
          class="h-11 w-11 rounded-full border-[3px] transition-transform hover:scale-110"
          :class="draft.color === col.id ? 'scale-110 border-ink shadow-[0_0_0_3px_#ffc83d]' : 'border-white shadow'"
          :style="{ background: col.hex }"
          @click="draft.color = col.id"
        />
      </div>
    </section>
    <section class="card p-4">
      <h2 class="mb-2 text-sm font-semibold text-ink-soft">Frisur</h2>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="h in hairs"
          :key="h.id"
          :disabled="disabled"
          :title="h.label"
          class="flex w-24 flex-col items-center rounded-xl border-2 p-1 transition-transform hover:-translate-y-0.5"
          :class="draft.hair === h.id ? 'border-ink bg-amber-100 shadow-[0_2px_0_#3b2352]' : 'border-transparent bg-white/60'"
          @click="draft.hair = h.id"
        >
          <ChickenImg :look="h.look" class="h-20 w-20" />
          <span class="text-xs">{{ h.label }}</span>
        </button>
      </div>
      <p v-if="hairHidden" class="mt-2 text-xs text-stone-500">⛑ Dein Helm verdeckt die Frisur gerade.</p>
    </section>
  </div>
</template>
