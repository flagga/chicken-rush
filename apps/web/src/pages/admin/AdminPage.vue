<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { api, ApiError } from '../../api';

interface Overview {
  event: { name: string; state: string; paused: boolean; timezone: string; eventDate: string | null; raceTime: string | null; rosterFrozenAt: string | null; rounds: Array<{ index: number; time: string | null; override: string | null; open: boolean }> };
  players: Array<{ id: number; name: string; claimed: boolean; questionnaire: boolean; eligible: boolean; coins: number; correct: number; answeredQuestions: number }>;
  questions: Array<{ id: number; prompt: string; options: string[] }>;
  allowDemoData: boolean;
}

const data = ref<Overview | null>(null);
const needsLogin = ref(false);
const password = ref('');
const message = ref('');
const error = ref('');
const names = ref('');
const demoCount = ref(8);
const schedule = reactive({ eventDate: '', roundTimes: ['10:00', '11:00', '12:00', '13:00', '14:00'], raceTime: '15:00' });
const questionsDraft = ref<Array<{ prompt: string; options: string[] }>>([]);

const stats = computed(() => {
  const p = data.value?.players ?? [];
  return { total: p.length, claimed: p.filter((x) => x.claimed).length, questionnaire: p.filter((x) => x.questionnaire).length };
});

function apply(o: Overview) {
  data.value = o;
  schedule.eventDate = o.event.eventDate ?? new Date().toISOString().slice(0, 10);
  o.event.rounds.forEach((r, i) => (schedule.roundTimes[i] = r.time ?? schedule.roundTimes[i]!));
  schedule.raceTime = o.event.raceTime ?? schedule.raceTime;
  questionsDraft.value = o.questions.map((q) => ({ prompt: q.prompt, options: [...q.options] }));
}

async function run(fn: () => Promise<Overview>, ok = 'Gespeichert.') {
  error.value = '';
  message.value = '';
  try {
    apply(await fn());
    message.value = ok;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) needsLogin.value = true;
    error.value = e instanceof Error ? e.message : String(e);
  }
}

onMounted(() => run(() => api<Overview>('/admin/overview'), ''));

async function login() {
  error.value = '';
  try {
    await api('/admin/login', { method: 'POST', body: { password: password.value } });
    needsLogin.value = false;
    password.value = '';
    await run(() => api<Overview>('/admin/overview'), '');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

const post = (path: string, body: unknown = {}) => () => api<Overview>(path, { method: 'POST', body });
const put = (path: string, body: unknown) => () => api<Overview>(path, { method: 'PUT', body });
const confirmRun = (text: string, fn: () => Promise<Overview>, ok?: string) => confirm(text) && run(fn, ok);
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">Admin</h1>
    <form v-if="needsLogin" class="max-w-sm space-y-2 rounded border bg-white p-4" @submit.prevent="login">
      <label class="block text-sm">Admin-Passwort <input v-model="password" type="password" class="mt-1 w-full rounded border px-2 py-1" autofocus /></label>
      <button class="rounded bg-stone-800 px-4 py-2 text-white">Anmelden</button>
      <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
    </form>

    <template v-else-if="data">
      <p v-if="message" class="rounded bg-green-50 p-2 text-sm text-green-800">{{ message }}</p>
      <p v-if="error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>

      <section class="rounded border bg-white p-4">
        <h2 class="mb-2 font-semibold">Event: {{ data.event.state }}<span v-if="data.event.paused"> (pausiert)</span></h2>
        <p class="mb-3 text-sm text-stone-600">{{ stats.total }} Teilnehmer · {{ stats.claimed }} angemeldet · {{ stats.questionnaire }} Fragebögen abgegeben</p>
        <div class="flex flex-wrap gap-2">
          <button v-if="data.event.state === 'setup'" class="rounded bg-amber-500 px-3 py-1 text-white" @click="confirmRun('Event öffnen? Danach sind die Fragen gesperrt.', post('/admin/event/open'), 'Event geöffnet: Anmeldung und Fragebogen sind freigegeben.')">
            Event öffnen (Anmeldung + Fragebogen)
          </button>
          <button v-if="data.event.state === 'questionnaire'" class="rounded bg-amber-500 px-3 py-1 text-white" @click="confirmRun(`Teilnehmerliste einfrieren und Quiz starten? ${stats.questionnaire} Personen mit Fragebogen werden eingeteilt, spätere nicht mehr.`, post('/admin/event/start-quiz'), 'Quiz gestartet.')">
            Teilnehmer einfrieren + Quiz starten
          </button>
          <button v-if="!data.event.paused" class="rounded border px-3 py-1" @click="run(post('/admin/event/pause'), 'Pausiert.')">Pause</button>
          <button v-else class="rounded border px-3 py-1" @click="run(post('/admin/event/resume'), 'Fortgesetzt.')">Fortsetzen</button>
        </div>
      </section>

      <section class="rounded border bg-white p-4">
        <h2 class="mb-2 font-semibold">Zeitplan ({{ data.event.timezone }})</h2>
        <div class="flex flex-wrap items-end gap-3 text-sm">
          <label>Datum <input v-model="schedule.eventDate" type="date" class="block rounded border px-2 py-1" /></label>
          <label v-for="(r, i) in data.event.rounds" :key="r.index">
            Runde {{ r.index }} <input v-model="schedule.roundTimes[i]" type="time" class="block rounded border px-2 py-1" />
          </label>
          <label>Rennen <input v-model="schedule.raceTime" type="time" class="block rounded border px-2 py-1" /></label>
          <button class="rounded bg-stone-800 px-3 py-1 text-white" @click="run(put('/admin/schedule', schedule))">Speichern</button>
        </div>
        <table class="mt-3 text-sm">
          <tr v-for="r in data.event.rounds" :key="r.index">
            <td class="pr-3">Runde {{ r.index }}</td>
            <td class="pr-3">{{ r.open ? '🟢 offen' : '⚪ zu' }}</td>
            <td class="pr-3 text-stone-500">{{ r.override ? `manuell ${r.override === 'open' ? 'geöffnet' : 'gesperrt'}` : 'nach Zeitplan' }}</td>
            <td class="space-x-1">
              <button class="rounded border px-2" @click="run(put(`/admin/rounds/${r.index}`, { override: 'open' }))">öffnen</button>
              <button class="rounded border px-2" @click="run(put(`/admin/rounds/${r.index}`, { override: 'closed' }))">sperren</button>
              <button class="rounded border px-2" @click="run(put(`/admin/rounds/${r.index}`, { override: null }))">Zeitplan</button>
            </td>
          </tr>
        </table>
      </section>

      <section class="rounded border bg-white p-4">
        <h2 class="mb-2 font-semibold">Teilnehmer</h2>
        <div class="mb-3 flex flex-wrap items-end gap-2">
          <textarea v-model="names" rows="3" placeholder="Ein Name pro Zeile" class="w-72 rounded border px-2 py-1 text-sm" />
          <button class="rounded bg-stone-800 px-3 py-1 text-sm text-white" @click="run(post('/admin/players', { names }), 'Importiert.').then(() => (names = ''))">Importieren</button>
          <template v-if="data.allowDemoData">
            <input v-model.number="demoCount" type="number" min="1" max="40" class="w-16 rounded border px-2 py-1 text-sm" />
            <button class="rounded border px-3 py-1 text-sm" @click="run(post('/admin/demo-players', { count: demoCount }), 'Testhühner angelegt.')">Testhühner mit Fragebogen anlegen</button>
          </template>
        </div>
        <table class="w-full text-sm tabular-nums">
          <tr class="text-left text-stone-500"><th>Name</th><th>angemeldet</th><th>Fragebogen</th><th>im Quiz</th><th>Tipps</th><th>Coins</th><th></th></tr>
          <tr v-for="p in data.players" :key="p.id" class="border-t">
            <td>{{ p.name }}</td>
            <td>{{ p.claimed ? '✓' : '' }}</td>
            <td>{{ p.questionnaire ? '✓' : '' }}</td>
            <td>{{ p.eligible ? '✓' : '' }}</td>
            <td>{{ p.correct }} / {{ p.answeredQuestions * 3 }}</td>
            <td>{{ p.coins }}</td>
            <td class="space-x-1 text-right">
              <button v-if="p.claimed" class="rounded border px-2" @click="confirmRun(`Anmeldung von ${p.name} zurücksetzen? Die Person kann sich dann neu anmelden.`, post(`/admin/players/${p.id}/reset-session`), 'Zurückgesetzt.')">Anmeldung zurücksetzen</button>
              <button v-if="!p.questionnaire" class="rounded border px-2" @click="confirmRun(`${p.name} löschen?`, () => api<Overview>(`/admin/players/${p.id}`, { method: 'DELETE' }), 'Gelöscht.')">löschen</button>
            </td>
          </tr>
        </table>
      </section>

      <section class="rounded border bg-white p-4">
        <h2 class="mb-2 font-semibold">Fragen <span v-if="data.event.state !== 'setup'" class="text-sm font-normal text-stone-500">(gesperrt seit Event-Öffnung)</span></h2>
        <div v-for="(q, i) in questionsDraft" :key="i" class="mb-3 border-b pb-3 last:border-0">
          <input v-model="q.prompt" :disabled="data.event.state !== 'setup'" class="mb-1 w-full rounded border px-2 py-1 text-sm font-semibold" />
          <div class="grid grid-cols-2 gap-1 sm:grid-cols-4">
            <input v-for="(_, j) in q.options" :key="j" v-model="q.options[j]" :disabled="data.event.state !== 'setup'" class="rounded border px-2 py-1 text-sm" />
          </div>
        </div>
        <button v-if="data.event.state === 'setup'" class="rounded bg-stone-800 px-3 py-1 text-sm text-white" @click="run(put('/admin/questions', { questions: questionsDraft }))">Fragen speichern</button>
      </section>

      <button class="text-sm text-stone-500 underline" @click="api('/admin/logout', { method: 'POST' }).then(() => (needsLogin = true))">Abmelden</button>
    </template>
  </main>
</template>
