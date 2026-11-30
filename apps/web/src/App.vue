<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { session } from './session';

const route = useRoute();
/** Players never see the developer links; they show in dev builds and on the admin/dev pages themselves. */
const devLinks = computed(() => import.meta.env.DEV || route.path.startsWith('/admin') || route.path.startsWith('/dev'));
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-amber-200 bg-amber-100 px-4 py-2">
      <RouterLink to="/" class="font-bold">🐔 Chicken Rush</RouterLink>
      <nav v-if="session.me" class="flex gap-4 text-sm">
        <RouterLink to="/" class="hover:underline" exact-active-class="font-semibold">Übersicht</RouterLink>
        <RouterLink to="/quiz" class="hover:underline" active-class="font-semibold">Quiz</RouterLink>
        <RouterLink to="/rangliste" class="hover:underline" active-class="font-semibold">Rangliste</RouterLink>
        <RouterLink to="/shop" class="hover:underline" active-class="font-semibold">Shop</RouterLink>
        <RouterLink to="/fitness" class="hover:underline" active-class="font-semibold">Fitness</RouterLink>
        <RouterLink to="/huhn" class="hover:underline" active-class="font-semibold">Huhn</RouterLink>
        <RouterLink to="/training" class="hover:underline" active-class="font-semibold">Training</RouterLink>
        <RouterLink v-if="['lobby', 'racing'].includes(session.event?.state ?? '')" to="/lobby" class="font-semibold text-green-700 hover:underline">Lobby</RouterLink>
        <RouterLink v-if="session.event?.state === 'published'" to="/ergebnis" class="font-semibold text-green-700 hover:underline">Ergebnis</RouterLink>
      </nav>
      <span v-if="session.me" class="ml-auto text-sm tabular-nums">{{ session.me.name }} · 🪙 {{ session.me.coins }}</span>
    </header>
    <RouterLink v-if="session.newRound" to="/quiz" class="block bg-green-600 px-4 py-2 text-center font-semibold text-white">
      🐣 Quizrunde {{ session.newRound }} ist freigeschaltet – jetzt tippen!
    </RouterLink>
    <div class="flex-1"><RouterView /></div>
    <footer v-if="devLinks" class="flex flex-wrap gap-4 border-t border-amber-200 px-4 py-2 text-xs text-stone-500">
      <RouterLink to="/admin">Admin</RouterLink>
      <RouterLink to="/dev/status">Systemstatus</RouterLink>
      <RouterLink to="/dev/sandbox">Physik-Sandbox</RouterLink>
      <RouterLink to="/dev/race">Multiplayer-Test</RouterLink>
      <RouterLink to="/dev/assets">Asset-Vorschau</RouterLink>
    </footer>
  </div>
</template>
