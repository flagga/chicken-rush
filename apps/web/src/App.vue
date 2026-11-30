<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { session } from './session';
import { music, setSound, sound } from './audio';
import FunRaceBanner from './components/FunRaceBanner.vue';
import OmaLayer from './components/OmaLayer.vue';
import PlaceNav from './components/PlaceNav.vue';
import StallBar from './components/StallBar.vue';
import { hush } from './story/say';

const route = useRoute();
// Menu music on the pages; the game scenes switch to the music of the world they show.
watch(
  () => route.path,
  (path) => {
    hush();
    if (!/^\/(rennen|uebungshof|dev\/(sandbox|race))/.test(path)) music(path.startsWith('/admin') || path.startsWith('/dev') ? null : 'menu');
  },
  { immediate: true },
);
/** Players never see the developer links; they show in dev builds and on the admin/dev pages themselves. */
const devLinks = computed(() => import.meta.env.DEV || route.path.startsWith('/admin') || route.path.startsWith('/dev'));
/** Story pages (legend, hatching) take the whole screen; admin and dev pages keep the plain look. */
const fullscreen = computed(() => !!route.meta.fullscreen);
const plain = computed(() => route.path.startsWith('/admin') || route.path.startsWith('/dev'));
</script>

<template>
  <div class="flex min-h-screen flex-col" :class="{ straw: !plain }">
    <template v-if="!fullscreen">
      <StallBar v-if="session.me && !plain" />
      <header v-else class="wood-beam flex items-center gap-4 px-4 py-2 text-white">
        <RouterLink to="/" class="text-xl font-semibold text-amber-200 [text-shadow:0_2px_0_#3b2352]">🐔 Chicken Rush</RouterLink>
        <button class="ml-auto text-xl" :title="sound.on ? 'Ton aus' : 'Ton an'" @click="setSound(!sound.on)">{{ sound.on ? '🔊' : '🔈' }}</button>
      </header>
      <PlaceNav v-if="session.me && !plain" />
      <FunRaceBanner v-if="!route.path.startsWith('/rennen')" />
    </template>
    <div class="flex-1"><RouterView /></div>
    <OmaLayer v-if="!plain" />
    <footer v-if="!fullscreen" class="flex flex-wrap gap-4 border-t border-amber-200 px-4 py-2 text-xs text-stone-500">
      <RouterLink to="/credits">Credits</RouterLink>
      <template v-if="devLinks">
        <RouterLink to="/admin">Admin</RouterLink>
        <RouterLink to="/dev/status">Systemstatus</RouterLink>
        <RouterLink to="/dev/sandbox">Physik-Sandbox</RouterLink>
        <RouterLink to="/dev/race">Multiplayer-Test</RouterLink>
        <RouterLink to="/dev/assets">Asset-Vorschau</RouterLink>
      </template>
    </footer>
  </div>
</template>
