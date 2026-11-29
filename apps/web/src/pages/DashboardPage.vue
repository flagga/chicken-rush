<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { formatTime } from '../api';
import { refreshMe, session, setSound, soundEnabled } from '../session';

const sound = ref(soundEnabled());
const canNotify = ref('Notification' in window && Notification.permission === 'default');
const tz = computed(() => session.event?.timezone ?? 'Europe/Vienna');
const nextRound = computed(() => session.event?.rounds.find((r) => !r.open));
const openRounds = computed(() => session.event?.rounds.filter((r) => r.open).length ?? 0);

onMounted(() => void refreshMe());

async function enableNotifications() {
  await Notification.requestPermission();
  canNotify.value = false;
}

function toggleSound() {
  sound.value = !sound.value;
  setSound(sound.value);
}

const TILES = [
  { to: '/shop', title: '🛒 Shop', text: 'Ausrüstung und Spezialitems' },
  { to: '/fitness', title: '🏋️ Fitnessstudio', text: 'Tempo, Sprungkraft, Ausdauer' },
  { to: '/huhn', title: '🎨 Huhn gestalten', text: 'Name, Farbe, Frisur – gratis' },
  { to: '/training', title: '🏃 Training', text: 'Build ausprobieren' },
];

const STATE_TEXT: Record<string, string> = {
  setup: 'Vorbereitung',
  questionnaire: 'Fragebogen-Phase',
  quiz: 'Quiz läuft',
  lobby: 'Lobby offen',
  racing: 'Rennen läuft',
  finished: 'Rennen beendet',
  published: 'Ergebnisse veröffentlicht',
};
</script>

<template>
  <main v-if="session.me && session.event" class="mx-auto max-w-3xl space-y-4 p-4">
    <section class="flex flex-wrap items-center justify-between gap-3 rounded border border-amber-200 bg-white p-4">
      <div>
        <h1 class="text-2xl font-bold">Hallo {{ session.me.name }}!</h1>
        <p class="text-stone-600">
          {{ STATE_TEXT[session.event.state] }}<span v-if="session.event.paused"> · pausiert</span>
          <span v-if="session.event.racePlannedAt"> · Rennen geplant um {{ formatTime(session.event.racePlannedAt, tz) }}</span>
        </p>
      </div>
      <div class="text-right">
        <div class="text-3xl font-bold tabular-nums">🪙 {{ session.me.coins }}</div>
        <div class="text-sm text-stone-600">Quizplatz {{ session.me.quizRank ?? '–' }} · {{ session.me.correct }} richtige Tipps</div>
      </div>
    </section>

    <RouterLink v-if="session.event.state === 'lobby'" to="/lobby" class="block rounded border border-green-500 bg-green-100 p-4 font-semibold">
      🏁 Die Lobby ist offen! {{ session.me.ready ? 'Du bist bereit.' : 'Jetzt „Bereit“ drücken.' }}
    </RouterLink>
    <RouterLink v-if="session.event.state === 'racing'" to="/rennen" class="block rounded border border-green-500 bg-green-100 p-4 font-semibold">🏁 Das Rennen läuft – jetzt einsteigen!</RouterLink>
    <RouterLink v-if="session.event.state === 'published'" to="/ergebnis" class="block rounded border border-amber-500 bg-amber-100 p-4 font-semibold">🏆 Das Ergebnis ist da!</RouterLink>
    <section v-if="!session.me.questionnaireSubmitted" class="rounded border border-amber-400 bg-amber-100 p-4">
      Bitte zuerst den <RouterLink to="/fragebogen" class="font-semibold underline">Fragebogen</RouterLink> ausfüllen.
    </section>
    <section v-else-if="session.event.state === 'questionnaire'" class="rounded border border-amber-200 bg-white p-4">
      Fragebogen abgegeben. Das Quiz startet, sobald der Admin die Runden freigibt.
    </section>
    <section v-else-if="!session.me.eligible && session.event.state !== 'setup'" class="rounded border border-stone-200 bg-white p-4 text-stone-600">
      Dein Fragebogen kam nach dem Quizstart – du bist nicht in den Quizrunden eingeteilt. Beim Rennen bist du trotzdem dabei.
    </section>

    <section class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <RouterLink to="/quiz" class="rounded border border-amber-300 bg-white p-4 hover:bg-amber-50">
        <div class="text-lg font-semibold">🧠 Quiz</div>
        <div class="text-sm text-stone-600">{{ openRounds }} von {{ session.event.rounds.length }} Runden offen</div>
        <div v-if="nextRound?.opensAt" class="text-sm text-stone-600">nächste um {{ formatTime(nextRound.opensAt, tz) }}</div>
      </RouterLink>
      <RouterLink to="/rangliste" class="rounded border border-amber-300 bg-white p-4 hover:bg-amber-50">
        <div class="text-lg font-semibold">🏆 Rangliste</div>
        <div class="text-sm text-stone-600">Wer kennt die Kollegen am besten?</div>
      </RouterLink>
      <RouterLink v-for="t in TILES" :key="t.to" :to="t.to" class="rounded border border-amber-300 bg-white p-4 hover:bg-amber-50">
        <div class="text-lg font-semibold">{{ t.title }}</div>
        <div class="text-sm text-stone-600">{{ t.text }}</div>
      </RouterLink>
    </section>

    <section class="flex flex-wrap gap-3 text-sm">
      <button v-if="canNotify" class="rounded border px-3 py-1" @click="enableNotifications">🔔 Benachrichtigung bei neuer Runde</button>
      <button class="rounded border px-3 py-1" @click="toggleSound">{{ sound ? '🔊 Gackern an' : '🔈 Gackern aus' }}</button>
    </section>
  </main>
</template>
