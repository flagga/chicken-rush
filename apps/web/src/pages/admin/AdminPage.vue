<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { api, ApiError } from '../../api';
import { EVENT_STATE_LABEL, LEVEL_LABEL } from '../../labels';
import { gameConfig } from '../../game/data';

interface Overview {
  event: { name: string; state: string; paused: boolean; timezone: string; eventDate: string | null; raceTime: string | null; rosterFrozenAt: string | null; rounds: Array<{ index: number; time: string | null; override: string | null; open: boolean }> };
  players: Array<{ id: number; name: string; claimed: boolean; questionnaire: boolean; eligible: boolean; coins: number; correct: number; answeredQuestions: number }>;
  questions: Array<{ id: number; prompt: string; options: string[] }>;
  allowDemoData: boolean;
  lobby: { readyCount: number; players: Array<{ name: string; ready: boolean }> };
  race: { id: string; status: string; participants: number; abortReason: string | null; results: Array<{ rank: number; name: string; chickenName: string; status: string; finishMs: number | null }> } | null;
  fun: { id: string; status: string; levelId: string; count: number; names: string[] } | null;
  lastFun: { id: string; status: string; levelId: string; results: Array<{ rank: number; name: string; chickenName: string; status: string; finishMs: number | null }> } | null;
}

interface PlayerDetail {
  id: number;
  name: string;
  coins: number;
  inventory: Array<{ itemId: string; quantity: number; unitPricePaid: number }>;
  equipment: Record<string, string>;
  training: Record<string, number>;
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
const includeNotReady = ref(false);
const funLevel = ref('track');
const editing = ref<PlayerDetail | null>(null);
const edit = reactive({ name: '', coins: 0 });
const itemName = (id: string) => [...gameConfig.equipment, ...gameConfig.specialItems].find((i) => i.id === id)?.name ?? id;

async function openEditor(id: number) {
  if (editing.value?.id === id) return void (editing.value = null);
  try {
    editing.value = await api<PlayerDetail>(`/admin/players/${id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    return;
  }
  edit.name = editing.value.name;
  edit.coins = editing.value.coins;
}

/** Save name/coins, reload the panel's build view. */
async function saveEditor() {
  if (!editing.value) return;
  const id = editing.value.id;
  // Only what was changed: the shown balance may be stale (the player may have bought something meanwhile).
  const body: { name?: string; coins?: number } = {};
  if (edit.name !== editing.value.name) body.name = edit.name;
  if (edit.coins !== editing.value.coins) body.coins = edit.coins;
  await run(put(`/admin/players/${id}`, body), 'Spieler gespeichert.');
  editing.value = await api<PlayerDetail>(`/admin/players/${id}`);
}

async function resetBuild() {
  if (!editing.value || !confirm(`Ausrüstung, Items und Training von ${editing.value.name} vollständig zurückgeben? Die Coins werden erstattet.`)) return;
  const id = editing.value.id;
  await run(post(`/admin/players/${id}/reset-build`), 'Build zurückgesetzt, Coins erstattet.');
  editing.value = await api<PlayerDetail>(`/admin/players/${id}`);
  edit.coins = editing.value.coins;
}
const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);

function abortRace() {
  const reason = prompt('Rennen wirklich abbrechen? Grund (wird protokolliert):', 'Technisches Problem');
  if (reason !== null) void run(post('/admin/race/abort', { reason }), 'Rennen abgebrochen.');
}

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

/** Reset after a test day; the word must be typed, so a stray click cannot wipe the event. */
function reset(keepPlayers: boolean) {
  const what = keepPlayers ? 'den ganzen Spielstand (die Teilnehmerliste bleibt)' : 'ALLES inklusive Teilnehmerliste';
  const typed = window.prompt(`Das löscht ${what}. Zum Bestätigen ZURÜCKSETZEN eintippen:`);
  if (typed === null) return;
  void run(post('/admin/event/reset', { confirm: typed.trim(), keepPlayers }), 'Zurückgesetzt. Das Event steht wieder auf „Vorbereitung“.');
}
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
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-semibold">Event: {{ EVENT_STATE_LABEL[data.event.state] ?? data.event.state }}<span v-if="data.event.paused"> (pausiert)</span></h2>
          <!-- Consistent SQLite copy; take one before the event, after the quiz and after the race. -->
          <a href="/api/admin/backup" class="rounded border px-3 py-1 text-sm" download>💾 Datenbank-Backup herunterladen</a>
        </div>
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

      <section v-if="['quiz', 'lobby', 'racing', 'finished', 'published'].includes(data.event.state)" class="rounded border bg-white p-4">
        <h2 class="mb-2 font-semibold">Lobby &amp; Rennen</h2>
        <div class="flex flex-wrap items-center gap-2">
          <button v-if="data.event.state === 'quiz'" class="rounded bg-amber-500 px-3 py-1 text-white" @click="confirmRun('Lobby öffnen? Spieler können dann „Bereit“ drücken; das Quiz bleibt nachholbar.', post('/admin/event/open-lobby'), 'Lobby geöffnet.')">Lobby öffnen</button>
          <template v-if="data.event.state === 'lobby'">
            <span class="text-sm">{{ data.lobby.readyCount }} von {{ data.lobby.players.length }} angemeldeten Spielern bereit</span>
            <label class="flex items-center gap-1 text-sm"><input v-model="includeNotReady" type="checkbox" /> auch nicht bereite mitnehmen</label>
            <button class="rounded bg-green-600 px-3 py-1 font-semibold text-white" @click="confirmRun(`Rennen jetzt starten? Ausrüstung aller Teilnehmer wird eingefroren.`, post('/admin/race/start', { includeNotReady }), 'Rennen gestartet – Spieler werden verbunden, nach spätestens 20 s beginnt die Kamerafahrt.')">Rennen starten</button>
          </template>
          <template v-if="data.race?.status === 'running'">
            <span class="text-sm">🏁 {{ data.race.id }} läuft · {{ data.race.participants }} Teilnehmer</span>
            <RouterLink to="/rennen?admin=1" class="rounded border px-3 py-1 text-sm">Zuschauen</RouterLink>
            <button class="rounded bg-red-600 px-3 py-1 text-sm text-white" @click="abortRace">Notfall-Abbruch</button>
          </template>
          <template v-if="data.race?.status === 'aborted'">
            <span class="text-sm text-red-700">Abgebrochen: {{ data.race.abortReason }}</span>
            <button class="rounded bg-amber-500 px-3 py-1 text-sm text-white" @click="confirmRun('Neues Rennen mit exakt derselben Ausrüstung aller Teilnehmer starten?', post('/admin/race/restart'), 'Neustart läuft.')">Neustart mit gleicher Ausrüstung</button>
            <button class="rounded border px-3 py-1 text-sm" @click="confirmRun('Zurück zur Lobby? Spieler können dann wieder einkaufen und umrüsten.', post('/admin/race/back-to-lobby'), 'Lobby wieder offen.')">Zurück zur Lobby</button>
          </template>
          <template v-if="data.race?.status === 'failed' && data.event.state === 'lobby'">
            <span class="text-sm text-red-700">Letzter Start fehlgeschlagen: {{ data.race.abortReason }}</span>
          </template>
          <button v-if="data.event.state === 'finished'" class="rounded bg-amber-500 px-3 py-1 text-white" @click="confirmRun('Ergebnis jetzt für alle veröffentlichen?', post('/admin/race/publish'), 'Ergebnis veröffentlicht.')">Ergebnis veröffentlichen</button>
          <button v-if="data.event.state === 'finished'" class="rounded border border-red-600 px-3 py-1 text-sm text-red-700" @click="confirmRun('Dieses Ergebnis verwerfen? Danach kannst du das Rennen mit gleicher Ausrüstung neu starten oder zurück zur Lobby gehen.', post('/admin/race/discard'), 'Ergebnis verworfen.')">Ergebnis verwerfen</button>
          <span v-if="data.event.state === 'published'" class="text-sm text-green-700">Ergebnis ist veröffentlicht.</span>
        </div>
        <table v-if="data.race?.results.length" class="mt-3 text-sm tabular-nums">
          <tr v-for="r in data.race.results" :key="r.name">
            <td class="pr-3">{{ r.status === 'dnf' ? 'DNF' : r.rank + '.' }}</td>
            <td class="pr-3">{{ r.name }} <span class="text-stone-500">({{ r.chickenName }})</span></td>
            <td class="text-right">{{ fmt(r.finishMs) }}</td>
          </tr>
        </table>
      </section>

      <section class="rounded border bg-white p-4">
        <h2 class="mb-1 font-semibold">Spaßrennen</h2>
        <p class="mb-2 text-sm text-stone-600">Jederzeit ein Rennen zum Spaß: alle angemeldeten Spieler sehen ein Banner und können mitmachen, jeder mit seinem aktuellen Build. Zählt nicht fürs Ergebnis, Items werden nicht verbraucht.</p>
        <div class="flex flex-wrap items-center gap-2">
          <template v-if="!data.fun">
            <select v-model="funLevel" class="rounded border px-2 py-1 text-sm">
              <option v-for="(label, id) in LEVEL_LABEL" :key="id" :value="id">{{ label }}</option>
            </select>
            <button class="rounded bg-amber-500 px-3 py-1 text-white" :disabled="data.event.state === 'racing'" @click="run(post('/admin/fun-race/open', { levelId: funLevel }), 'Anmeldung offen – die Spieler sehen jetzt ein Banner.')">Anmeldung öffnen</button>
          </template>
          <template v-else-if="data.fun.status === 'signup'">
            <span class="text-sm">📣 {{ LEVEL_LABEL[data.fun.levelId] ?? data.fun.levelId }} · {{ data.fun.count }} dabei<template v-if="data.fun.names.length">: {{ data.fun.names.join(', ') }}</template></span>
            <button class="rounded bg-green-600 px-3 py-1 font-semibold text-white" @click="run(post('/admin/fun-race/start'), 'Spaßrennen gestartet.')">Starten</button>
            <button class="rounded border px-3 py-1 text-sm" @click="run(post('/admin/fun-race/cancel'), 'Anmeldung geschlossen.')">Abbrechen</button>
          </template>
          <template v-else>
            <span class="text-sm">🏁 Spaßrennen läuft ({{ LEVEL_LABEL[data.fun.levelId] ?? data.fun.levelId }}, {{ data.fun.count }} Hühner)</span>
            <RouterLink to="/rennen?admin=1" class="rounded border px-3 py-1 text-sm">Zuschauen</RouterLink>
            <button class="rounded border px-3 py-1 text-sm" @click="confirmRun('Spaßrennen beenden?', post('/admin/fun-race/cancel'), 'Spaßrennen beendet.')">Beenden</button>
          </template>
          <button class="rounded border px-3 py-1 text-sm" @click="run(() => api<Overview>('/admin/overview'), '')">Aktualisieren</button>
        </div>
        <div v-if="data.lastFun?.results.length" class="mt-3 text-sm">
          <div class="mb-1 text-stone-500">Letztes Spaßrennen ({{ LEVEL_LABEL[data.lastFun.levelId] ?? data.lastFun.levelId }}):</div>
          <table class="tabular-nums">
            <tr v-for="r in data.lastFun.results" :key="r.name">
              <td class="pr-3">{{ r.status === 'dnf' ? 'DNF' : r.rank + '.' }}</td>
              <td class="pr-3">{{ r.name }}</td>
              <td class="text-right">{{ fmt(r.finishMs) }}</td>
            </tr>
          </table>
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
              <button class="rounded border px-2" @click="openEditor(p.id)">{{ editing?.id === p.id ? 'schließen' : 'bearbeiten' }}</button>
              <button v-if="p.claimed" class="rounded border px-2" @click="confirmRun(`Anmeldung von ${p.name} zurücksetzen? Die Person kann sich dann neu anmelden.`, post(`/admin/players/${p.id}/reset-session`), 'Zurückgesetzt.')">Anmeldung zurücksetzen</button>
              <button v-if="!p.questionnaire" class="rounded border px-2" @click="confirmRun(`${p.name} löschen?`, () => api<Overview>(`/admin/players/${p.id}`, { method: 'DELETE' }), 'Gelöscht.')">löschen</button>
            </td>
          </tr>
        </table>
        <div v-if="editing" class="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <h3 class="mb-2 font-semibold">{{ editing.name }} bearbeiten</h3>
          <div class="flex flex-wrap items-end gap-2">
            <label>Name <input v-model="edit.name" maxlength="40" class="block rounded border px-2 py-1" /></label>
            <label>Coins <input v-model.number="edit.coins" type="number" min="0" max="100000" step="50" class="block w-28 rounded border px-2 py-1" /></label>
            <button class="rounded bg-stone-800 px-3 py-1 text-white" @click="saveEditor">Speichern</button>
            <button class="rounded border border-red-300 px-3 py-1 text-red-700" @click="resetBuild">Build zurücksetzen (alles erstatten)</button>
          </div>
          <div class="mt-3 grid gap-1 sm:grid-cols-3">
            <div><strong>Angelegt:</strong> {{ Object.values(editing.equipment).map(itemName).join(', ') || '–' }}</div>
            <div><strong>Items:</strong> {{ editing.inventory.map((i) => `${itemName(i.itemId)} ×${i.quantity}`).join(', ') || '–' }}</div>
            <div><strong>Training:</strong> Tempo {{ editing.training.speed }} · Sprung {{ editing.training.jump }} · Flügel {{ editing.training.wings }}</div>
          </div>
          <p class="mt-2 text-stone-500">Coins werden als Admin-Korrektur gebucht. Zurücksetzen erstattet jeden Kauf zum bezahlten Preis.</p>
        </div>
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

      <!-- Danger zone: back to the start after a test day. Questions and schedule stay; download a backup first. -->
      <section class="rounded border border-red-300 bg-red-50 p-4">
        <h2 class="mb-1 font-semibold text-red-800">Zurücksetzen</h2>
        <p class="mb-3 text-sm text-stone-700">
          Löscht alle Anmeldungen, Fragebögen, Tipps, Coins, Käufe, Rennen und Ergebnisse; das Event steht danach wieder auf „Vorbereitung“.
          Fragen und Zeitplan bleiben. Vorher am besten oben ein Backup herunterladen.
        </p>
        <div class="flex flex-wrap gap-2">
          <button class="rounded bg-red-600 px-3 py-1 text-sm text-white" @click="reset(true)">Spielstand zurücksetzen (Teilnehmerliste bleibt)</button>
          <button class="rounded border border-red-600 px-3 py-1 text-sm text-red-700" @click="reset(false)">Alles leeren (auch Teilnehmerliste)</button>
        </div>
      </section>

      <button class="text-sm text-stone-500 underline" @click="api('/admin/logout', { method: 'POST' }).then(() => (needsLogin = true))">Abmelden</button>
    </template>
  </main>
</template>
