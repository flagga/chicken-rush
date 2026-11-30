<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import ChickenImg from './ChickenImg.vue';
import CornIcon from './CornIcon.vue';
import { formatTime } from '../api';
import { setSound, sound } from '../audio';
import { session } from '../session';

/** The stall beam (docs/UX_PLAN.md §2): own chicken → mirror, the hourglass to the next event, corn, sound. */
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 1000)));
onUnmounted(() => clearInterval(timer));

const me = computed(() => session.me);
const tz = computed(() => session.event?.timezone ?? 'Europe/Vienna');

function countdown(iso: string): string {
  const s = Math.max(0, Math.round((Date.parse(iso) - now.value) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')} h` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** The next thing that happens: a gossip round, the start line opening, the race, the crowning. */
const hourglass = computed(() => {
  const ev = session.event;
  if (!ev) return null;
  if (ev.state === 'published') return { icon: '👑', text: 'Das Goldene Huhn ist gekrönt!' };
  if (ev.state === 'racing') return { icon: '🏁', text: 'Der große Lauf läuft!' };
  if (ev.state === 'lobby') return { icon: '🏁', text: ev.racePlannedAt && Date.parse(ev.racePlannedAt) > now.value ? `Großer Lauf in ${countdown(ev.racePlannedAt)}` : 'Alle an die Startlinie!' };
  const round = ev.rounds.find((r) => !r.open && r.opensAt && Date.parse(r.opensAt) > now.value);
  if (ev.state === 'quiz' && round?.opensAt) return { icon: '🐣', text: `Gackerrunde ${round.index} in ${countdown(round.opensAt)}` };
  if (ev.racePlannedAt) return { icon: '🏁', text: `Großer Lauf um ${formatTime(ev.racePlannedAt, tz.value)}` };
  return null;
});

/** The corn counter hops when it changes. */
const bump = ref(false);
watch(
  () => me.value?.coins,
  (n, o) => {
    if (o === undefined || n === o) return;
    bump.value = false;
    requestAnimationFrame(() => (bump.value = true));
  },
);
</script>

<template>
  <header class="wood-beam flex items-center gap-4 px-4 py-1.5 text-white">
    <RouterLink to="/" class="title-font text-xl font-semibold text-amber-200 [text-shadow:0_2px_0_#3b2352]">🐔 Chicken Rush</RouterLink>
    <RouterLink v-if="me" to="/spiegel" class="flex items-center gap-2 rounded-xl px-2 hover:bg-white/10" title="Zum Spiegel">
      <ChickenImg :look="me.chicken" class="-my-2 h-14 w-14" />
      <span class="leading-tight">
        <span class="block font-semibold">{{ me.chicken.chickenName }}</span>
        <span class="block text-xs text-amber-100/80">{{ me.name }}</span>
      </span>
    </RouterLink>
    <div v-if="hourglass" class="mx-auto flex items-center gap-2 rounded-full bg-black/20 px-4 py-1 tabular-nums">
      <span class="hourglass">⏳</span><span>{{ hourglass.icon }} {{ hourglass.text }}</span>
    </div>
    <div v-else class="mx-auto" />
    <span v-if="me" class="corn-count flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-lg font-semibold tabular-nums" :class="{ bump }" title="Deine Körner">
      <CornIcon /> {{ me.coins }}
    </span>
    <button class="text-xl" :title="sound.on ? 'Ton aus' : 'Ton an'" @click="setSound(!sound.on)">{{ sound.on ? '🔊' : '🔈' }}</button>
  </header>
</template>
