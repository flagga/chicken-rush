<script setup lang="ts">
import Phaser from 'phaser';
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, formatTime } from '../api';
import { sfx } from '../audio';
import KeyHints from '../components/KeyHints.vue';
import { StartLineScene, type Runner } from '../game/story/StartLineScene';
import { STAGE } from '../game/story/stage';
import { refreshCoop, refreshEvent, refreshMe, session } from '../session';
import { hasArt } from '../story/art';
import { sayOnce } from '../story/say';

/**
 * The start line (docs/UX_PLAN.md §4): who is ready stands at the chalk line. "Bereit!" sends your chicken there
 * (and closes shop, fitness and mirror for you until you step back). When the admin starts, it is off to the race.
 */
interface Lobby { state: string; racePlannedAt: string | null; players: Array<{ name: string; ready: boolean }>; readyCount: number; ready: boolean }

const router = useRouter();
const host = ref<HTMLDivElement>();
const lobby = ref<Lobby | null>(null);
const error = ref('');
let timer: ReturnType<typeof setInterval> | undefined;
let game: Phaser.Game | undefined;
let scene: StartLineScene | undefined;

function runners(): Runner[] {
  return session.coop.map((c) => ({ id: c.id, look: { color: c.color, hair: c.hair, equipment: c.me ? (session.me?.chicken.equipment ?? []) : [] }, label: c.chickenName, ready: c.ready, me: c.me }));
}

async function load() {
  const [l] = await Promise.all([api<Lobby>('/lobby'), refreshCoop()]);
  lobby.value = l;
  scene?.sync(runners());
  // As soon as the admin starts, off to the race.
  if (l.state === 'racing') {
    const current = await api<{ race: { status: string } | null }>('/race/current');
    if (current.race?.status === 'running') await router.push('/rennen');
  }
}

onMounted(async () => {
  await load().catch(() => {});
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: STAGE.width, height: STAGE.height, banner: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY } });
  game.events.once('startline-ready', () => (scene = game!.scene.getScene('startline') as StartLineScene));
  game.scene.add('startline', StartLineScene, true, { runners: runners(), drawn: hasArt('hub/startline_bg') });
  timer = setInterval(() => void load().catch(() => {}), 3000);
});
onUnmounted(() => {
  clearInterval(timer);
  game?.destroy(true);
});

async function setReady(ready: boolean) {
  error.value = '';
  try {
    lobby.value = await api<Lobby>('/lobby/ready', { method: 'PUT', body: { ready } });
    await Promise.all([refreshMe(), refreshEvent(), refreshCoop()]);
    scene?.sync(runners());
    sfx(ready ? 'bok_happy' : 'cluck_2', { volume: 0.7 });
    if (ready) sayOnce('start');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <main class="p-4">
    <div class="mx-auto w-[min(100%,calc((100vh-19rem)*16/9))]">
      <div class="mb-3 flex flex-wrap items-center gap-3">
        <h1 class="place-title">🏁 Startlinie</h1>
        <span v-if="lobby" class="card px-3 py-1 text-lg font-semibold tabular-nums">{{ lobby.readyCount }} von {{ lobby.players.length }} bereit</span>
        <span v-if="lobby?.racePlannedAt" class="text-stone-600">Start geplant um {{ formatTime(lobby.racePlannedAt, session.event?.timezone ?? 'Europe/Vienna') }}</span>
        <div class="ml-auto">
          <template v-if="lobby && (lobby.state === 'lobby' || lobby.state === 'racing')">
            <button v-if="!lobby.ready" :disabled="lobby.state !== 'lobby'" class="btn px-10 text-2xl" @click="setReady(true)">Bereit! 🐔</button>
            <button v-else :disabled="lobby.state !== 'lobby'" class="btn-ghost px-4 py-2" @click="setReady(false)">↩ Doch nicht</button>
          </template>
        </div>
      </div>
      <p v-if="lobby && lobby.state !== 'lobby' && lobby.state !== 'racing'" class="mb-3 rounded-xl bg-amber-100 p-3">Das Tor ist noch zu. Kurz vor dem großen Lauf geht es auf.</p>
      <p v-if="error" class="mb-3 rounded-xl bg-red-50 p-2 text-sm text-red-700">{{ error }}</p>
      <p v-if="lobby?.state === 'racing'" class="mb-3 rounded-xl bg-green-100 p-3 text-lg font-semibold">Der große Lauf läuft! <RouterLink to="/rennen" class="underline">Hinein!</RouterLink></p>
      <div ref="host" class="aspect-video w-full overflow-hidden rounded-2xl border-4 border-ink shadow-[0_5px_0_#3b2352]" />
      <div class="mt-4 flex flex-wrap items-center justify-between gap-4">
        <KeyHints />
        <RouterLink to="/uebungshof" class="btn-ghost">🌾 Noch kurz üben</RouterLink>
      </div>
    </div>
  </main>
</template>
