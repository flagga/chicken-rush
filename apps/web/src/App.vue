<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { session } from './session';
import { music, setSound, sound } from './audio';
import FunRaceBanner from './components/FunRaceBanner.vue';

const route = useRoute();
/** Players never see the developer links; they show in dev builds and on the admin/dev pages themselves. */
// Menu music on the pages; the game scenes switch to the music of the world they show.
watch(
  () => route.path,
  (path) => {
    if (!/^\/(rennen|training|dev\/(sandbox|race))/.test(path)) music(path.startsWith('/admin') || path.startsWith('/dev') ? null : 'menu');
  },
  { immediate: true },
);
const devLinks = computed(() => import.meta.env.DEV || route.path.startsWith('/admin') || route.path.startsWith('/dev'));
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="flex flex-wrap items-center gap-x-6 gap-y-1 border-b-4 border-[#24142f] bg-ink px-4 py-2 text-white">
      <RouterLink to="/" class="text-xl font-semibold text-amber-300 [text-shadow:0_2px_0_#24142f]">🐔 Chicken Rush</RouterLink>
      <nav v-if="session.me" class="flex gap-4 text-sm">
        <RouterLink to="/" class="hover:underline" exact-active-class="font-semibold text-amber-300">Übersicht</RouterLink>
        <RouterLink to="/quiz" class="hover:underline" active-class="font-semibold text-amber-300">Quiz</RouterLink>
        <RouterLink to="/rangliste" class="hover:underline" active-class="font-semibold text-amber-300">Rangliste</RouterLink>
        <RouterLink to="/shop" class="hover:underline" active-class="font-semibold text-amber-300">Shop</RouterLink>
        <RouterLink to="/fitness" class="hover:underline" active-class="font-semibold text-amber-300">Fitness</RouterLink>
        <RouterLink to="/huhn" class="hover:underline" active-class="font-semibold text-amber-300">Huhn</RouterLink>
        <RouterLink to="/training" class="hover:underline" active-class="font-semibold text-amber-300">Training</RouterLink>
        <RouterLink v-if="['lobby', 'racing'].includes(session.event?.state ?? '')" to="/lobby" class="font-semibold text-green-300 hover:underline">Lobby</RouterLink>
        <RouterLink v-if="session.event?.state === 'published'" to="/ergebnis" class="font-semibold text-green-300 hover:underline">Ergebnis</RouterLink>
      </nav>
      <button class="ml-auto text-lg" :title="sound.on ? 'Ton aus' : 'Ton an'" @click="setSound(!sound.on)">{{ sound.on ? '🔊' : '🔈' }}</button>
      <span v-if="session.me" class="flex items-center gap-2 text-sm tabular-nums">{{ session.me.name }} · <img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ session.me.coins }}</span>
    </header>
    <RouterLink v-if="session.newRound" to="/quiz" class="block bg-green-600 px-4 py-2 text-center font-semibold text-white">
      🐣 Quizrunde {{ session.newRound }} ist freigeschaltet – jetzt tippen!
    </RouterLink>
    <FunRaceBanner v-if="!route.path.startsWith('/rennen')" />
    <div class="flex-1"><RouterView /></div>
    <footer class="flex flex-wrap gap-4 border-t border-amber-200 px-4 py-2 text-xs text-stone-500">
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
