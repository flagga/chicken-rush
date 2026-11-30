<script setup lang="ts">
import { phaserConfig } from '../game/view';
import Phaser from 'phaser';
import type { ResultsMessage, RosterEntry } from '@chicken-rush/game-core';
import { onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { gameConfig, levels } from '../game/data';
import { RaceConnection } from '../game/net/RaceConnection';
import { RaceScene } from '../game/RaceScene';

/**
 * M2 multiplayer test page. Uses temporary dev tickets from the game server (ALLOW_DEV_TICKETS=1);
 * from M6 on, Laravel issues tickets and the lobby comes from the real event flow.
 */

const PRESETS: Record<string, { label: string; training: Record<string, number>; equipped: string[]; inventory: Record<string, number> }> = {
  standard: { label: 'Standardhuhn (nichts gekauft)', training: {}, equipped: [], inventory: {} },
  speed: { label: 'Speed (Turbo-Treter, Speed 3, Sportschweif, 2 Nitro)', training: { speed: 3 }, equipped: ['turbo_shoes', 'sport_tail'], inventory: { nitro: 2 } },
  jump: { label: 'Parkour (Stiefel, Raketenschweif, Glücksbrille, Sprung 3, Sprungfeder)', training: { jump: 3 }, equipped: ['mountain_boots', 'rocket_tail', 'lucky_glasses'], inventory: { angel_feather: 2 } },
  chaos: { label: 'Chaos (Turbo, Helm, alle Items)', training: {}, equipped: ['turbo_shoes', 'eggshell_helmet'], inventory: { egg: 3, freeze: 3, shield: 2, nitro: 1, angel_feather: 1 } },
};

const form = reactive({ name: '', preset: 'standard', admin: false });
const status = ref<'form' | 'connecting' | 'lobby' | 'race' | 'closed' | 'reconnecting'>('form');
// Per browser tab: a reload or a dropped connection rejoins the same chicken with the same ticket.
const STORAGE_KEY = 'chicken-rush:dev-ticket';
let leaving = false;

function storedTicket(): { ticket: string; raceId: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function storeTicket(value: { ticket: string; raceId: string } | null) {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode): reconnect after reload is not possible, the race still works
  }
}
const error = ref('');
const roster = ref<RosterEntry[]>([]);
const phase = ref('lobby');
const results = ref<ResultsMessage | null>(null);
const conn = shallowRef<RaceConnection>();
const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;

async function join() {
  error.value = '';
  status.value = 'connecting';
  try {
    const preset = PRESETS[form.preset]!;
    const res = await fetch('/game/dev/ticket', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: form.name, admin: form.admin, training: preset.training, equipped: preset.equipped, inventory: preset.inventory }),
    });
    if (!res.ok) throw new Error(res.status === 404 ? 'Dev-Tickets sind auf diesem Server deaktiviert (ALLOW_DEV_TICKETS=1).' : `Ticket abgelehnt (${res.status})`);
    const t = (await res.json()) as { ticket: string; raceId: string };
    storeTicket(t);
    await connect(t.ticket, t.raceId);
  } catch (e) {
    status.value = 'form';
    const msg = e instanceof Error ? e.message : String(e);
    error.value = msg.includes('already started') ? 'Das Rennen läuft gerade. Nach dem Zieleinlauf öffnet automatisch ein neues.' : msg;
  }
}

async function connect(ticket: string, raceId: string) {
  const c = new RaceConnection(gameConfig, levels, {
    roster: (r) => (roster.value = r),
    phase: (p) => (phase.value = p),
    results: (r) => (results.value = r),
    closed: (code) => {
      if (leaving) return;
      if (code === 4001) {
        status.value = 'closed';
        error.value = 'Diese Sitzung wurde in einem anderen Tab übernommen.';
        return;
      }
      // Dropped connection: rejoin with the stored ticket; the chicken waited where it was.
      status.value = 'reconnecting';
      setTimeout(() => window.location.reload(), 1000);
    },
  });
  await c.connect(`${location.protocol}//${location.host}/game`, raceId, ticket);
  conn.value = c;
  roster.value = c.roster;
  phase.value = c.phase;
  startGame(c);
}

onMounted(async () => {
  const saved = storedTicket();
  if (!saved) return;
  status.value = 'connecting';
  try {
    await connect(saved.ticket, saved.raceId);
  } catch {
    storeTicket(null); // race over or ticket expired
    status.value = 'form';
  }
});

function startGame(c: RaceConnection) {
  status.value = 'race';
  requestAnimationFrame(() => {
    game = new Phaser.Game(phaserConfig(host.value!));
    game.scene.add("race", RaceScene, true, { conn: c });
    // QC scripts (scripts/qc/browser.mjs) reach the scene through this, as on the sandbox page.
    if (import.meta.env.DEV) (window as unknown as { __game?: Phaser.Game }).__game = game;
  });
}

function newRace() {
  storeTicket(null);
  window.location.reload();
}

const fmt = (ms: number | null) => (ms === null ? '–' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);

onUnmounted(() => {
  leaving = true;
  conn.value?.leave();
  game?.destroy(true);
});
</script>

<template>
  <main class="p-4">
    <form v-if="status === 'form' || status === 'connecting'" class="mx-auto max-w-md space-y-3 rounded border border-amber-200 bg-white p-4" @submit.prevent="join">
      <h1 class="text-xl font-bold">Multiplayer-Test (M2)</h1>
      <label class="block text-sm">Name
        <input v-model="form.name" required maxlength="30" class="mt-1 w-full rounded border px-2 py-1" />
      </label>
      <label class="block text-sm">Build
        <select v-model="form.preset" class="mt-1 w-full rounded border px-2 py-1">
          <option v-for="(p, key) in PRESETS" :key="key" :value="key">{{ p.label }}</option>
        </select>
      </label>
      <label class="flex items-center gap-2 text-sm"><input v-model="form.admin" type="checkbox" /> Ich starte das Rennen (Admin)</label>
      <button :disabled="status === 'connecting'" class="rounded bg-amber-500 px-4 py-2 font-semibold text-white disabled:opacity-50">Beitreten</button>
      <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
    </form>

    <section v-else class="flex flex-col gap-4 lg:flex-row">
      <div class="min-w-0 flex-1">
        <div ref="host" class="aspect-video max-h-[calc(100vh-8rem)] w-full overflow-hidden rounded border border-amber-300 bg-sky-100" />
        <p class="mt-2 text-sm text-stone-600">A/D ←/→ laufen · Leertaste springen · F Flügelschlag · 1–5 Items</p>
        <p v-if="status === 'reconnecting'" class="text-sm text-amber-700">Verbindung verloren – verbinde neu …</p>
        <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
      </div>
      <aside class="w-full shrink-0 space-y-4 lg:w-72">
        <div class="rounded border border-amber-200 bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Teilnehmer ({{ roster.length }})</h2>
          <ul>
            <li v-for="r in roster" :key="r.id" :class="r.connected ? '' : 'text-stone-400'">
              {{ r.name }}<span v-if="r.id === conn?.you"> (du)</span><span v-if="!r.connected"> – getrennt</span>
            </li>
          </ul>
          <button v-if="conn?.welcome.admin && phase === 'lobby'" class="mt-3 rounded bg-green-600 px-3 py-1 font-semibold text-white" @click="conn.startRace()">
            Rennen starten
          </button>
        </div>
        <div v-if="results" class="rounded border border-amber-200 bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Ergebnis</h2>
          <table class="w-full tabular-nums">
            <tr v-for="s in results.standings" :key="s.id">
              <td class="pr-2">{{ s.status === 'dnf' ? 'DNF' : s.rank + '.' }}</td>
              <td class="pr-2">{{ s.name }}</td>
              <td class="text-right">{{ fmt(s.finishMs) }}</td>
            </tr>
          </table>
          <button class="mt-3 rounded bg-amber-500 px-3 py-1 font-semibold text-white" @click="newRace">Neues Rennen</button>
        </div>
      </aside>
    </section>
  </main>
</template>
