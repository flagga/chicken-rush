<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import OmaPortrait from './OmaPortrait.vue';
import { next, oma } from '../story/say';
import { typewriter, type Typing } from '../story/typewriter';

/** Oma Gertrude's speech bubble, bottom left: read out with clucks, click (or Enter) shows all, a second click closes. */
const shown = ref('');
const talking = ref(false);
let typing: Typing | null = null;
/** Read out, the bubble closes by itself after a while (unless the mouse rests on it), so it never blocks a page. */
let closeTimer: ReturnType<typeof setTimeout> | undefined;
const hovering = ref(false);
function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => (hovering.value ? scheduleClose() : next()), 6500);
}

watch(
  () => oma.current,
  (line) => {
    typing?.stop();
    shown.value = '';
    if (!line) return;
    talking.value = true;
    clearTimeout(closeTimer);
    typing = typewriter(line.text, (t) => (shown.value = t), {
      onDone: () => {
        talking.value = false;
        scheduleClose();
      },
    });
  },
  { immediate: true },
);

function click() {
  if (typing && !typing.done) typing.skip();
  else next();
}
function key(e: KeyboardEvent) {
  if (!oma.current || e.key !== 'Enter' || (e.target as HTMLElement)?.closest('input,textarea,button')) return;
  click();
}
onMounted(() => window.addEventListener('keydown', key));
onUnmounted(() => {
  window.removeEventListener('keydown', key);
  typing?.stop();
  clearTimeout(closeTimer);
});
</script>

<template>
  <Transition name="oma">
    <div v-if="oma.current" class="fixed bottom-4 left-4 z-50 flex max-w-lg cursor-pointer items-end gap-2" role="status" @click="click" @mouseenter="hovering = true" @mouseleave="hovering = false">
      <OmaPortrait :pose="oma.current.pose" :talking="talking" class="h-24 w-24 shrink-0" />
      <div class="speech card mb-5 px-4 py-2.5 leading-snug">
        <div class="text-xs font-semibold tracking-wide text-ink-soft uppercase">Oma Gertrude</div>
        <span>{{ shown }}</span><span class="invisible">{{ oma.current.text.slice(shown.length) }}</span>
        <div class="mt-1 text-right text-xs text-stone-400">{{ talking ? '▸ Klick: alles zeigen' : '▸ Klick: weiter' }}</div>
      </div>
    </div>
  </Transition>
</template>
