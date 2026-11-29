<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { refreshMe, session } from '../session';

const router = useRouter();
const open = ref(true);
const players = ref<Array<{ id: number; name: string; claimed: boolean }>>([]);
const filter = ref('');
const error = ref('');
const busy = ref(false);

const shown = computed(() => players.value.filter((p) => p.name.toLowerCase().includes(filter.value.trim().toLowerCase())));

onMounted(async () => {
  if (session.me) return void router.replace('/');
  const r = await api<{ open: boolean; players: typeof players.value }>('/roster');
  open.value = r.open;
  players.value = r.players;
});

async function claim(id: number) {
  busy.value = true;
  error.value = '';
  try {
    await api('/session/claim', { method: 'POST', body: { playerId: id } });
    const me = await refreshMe();
    await router.replace(me?.questionnaireSubmitted ? '/' : '/fragebogen');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-xl p-4">
    <h1 class="mb-1 text-2xl font-bold">Willkommen bei Chicken Rush 🐔</h1>
    <p v-if="!open" class="rounded bg-amber-100 p-3">Die Anmeldung ist noch nicht geöffnet. Bitte später nochmal vorbeischauen.</p>
    <template v-else>
      <p class="mb-3 text-stone-600">Wähle deinen Namen. Ohne Passwort – bitte nur deinen eigenen.</p>
      <input v-model="filter" placeholder="Name suchen …" class="mb-3 w-full rounded border px-3 py-2" />
      <p v-if="error" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>
      <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <li v-for="p in shown" :key="p.id">
          <button
            :disabled="p.claimed || busy"
            class="w-full rounded border border-amber-300 bg-white px-3 py-2 text-left hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
            @click="claim(p.id)"
          >
            {{ p.name }} <span v-if="p.claimed" class="text-xs text-stone-500">(angemeldet)</span>
          </button>
        </li>
      </ul>
    </template>
  </main>
</template>
