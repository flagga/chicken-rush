<script setup lang="ts">
import Phaser from 'phaser';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { StallScene, type StallSpot } from '../game/story/StallScene';
import { STAGE } from '../game/story/stage';
import { refreshCoop, refreshMe, session } from '../session';
import { storyArt } from '../story/art';
import { closedPlaces, nextStep } from '../story/next';
import { OMA_LOOK } from '../story/oma';
import { place, type PlaceId } from '../story/places';
import { say, sayOnce } from '../story/say';

/**
 * The stall (docs/UX_PLAN.md §4): the start page as a picture. Click a place: your chicken walks there and it opens.
 * The place that is next glows, Oma stands next to it and says why.
 */
const router = useRouter();
const host = ref<HTMLDivElement>();
const canNotify = ref('Notification' in window && Notification.permission === 'default');
let game: Phaser.Game | undefined;
let scene: StallScene | undefined;

/** The places along the stall floor, left to right. */
const SPOTS: Array<[PlaceId, number]> = [['book', 190], ['gossip', 450], ['ladder', 700], ['mirror', 900], ['shop', 1120], ['gym', 1350], ['start', 1600], ['yard', 1800]];

const me = computed(() => session.me);
const state = computed(() => ({ next: nextStep.value?.place ?? null, closed: closedPlaces.value }));
/** Oma's hint for what is next, once per visit of the stall and state. */
const hinted = new Set<string>();

function hint() {
  const step = nextStep.value;
  if (step && !hinted.has(step.place)) {
    hinted.add(step.place);
    say(step.line, 'talk');
  }
}

onMounted(async () => {
  await refreshMe();
  const coop = await refreshCoop().catch(() => []);
  const spots: StallSpot[] = SPOTS.map(([id, x]) => ({ id, x, icon: place(id).icon, name: place(id).name }));
  const drawn = [...storyArt.files].filter((f) => f.startsWith('hub/hub_')).map((f) => f.slice('hub/hub_'.length));
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: STAGE.width, height: STAGE.height, banner: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY } });
  game.events.once('stall-ready', () => {
    scene = game!.scene.getScene('stall') as StallScene;
    sayOnce('stall');
    hint();
  });
  game.events.on('go', (id: PlaceId) => void router.push(place(id).path));
  game.events.on('legend', () => void router.push('/legende'));
  game.scene.add('stall', StallScene, true, {
    setup: {
      me: { color: me.value!.chicken.color, hair: me.value!.chicken.hair, equipment: me.value!.chicken.equipment },
      others: coop.filter((c) => !c.me).slice(0, 24).map((c) => ({ id: c.id, look: { color: c.color, hair: c.hair, equipment: [] }, label: c.chickenName })),
      oma: OMA_LOOK,
      spots,
      state: state.value,
      drawn,
    },
  });
});
watch(state, (s) => {
  scene?.applyState(s);
  hint();
});
onUnmounted(() => game?.destroy(true));

async function enableNotifications() {
  await Notification.requestPermission();
  canNotify.value = false;
}
</script>

<template>
  <main v-if="me" class="p-3">
    <div ref="host" class="stall-stage mx-auto aspect-video w-[min(100%,calc((100vh-11rem)*16/9))] overflow-hidden rounded-2xl border-4 border-ink shadow-[0_5px_0_#3b2352]" />
    <section class="mx-auto mt-3 flex w-[min(100%,calc((100vh-11rem)*16/9))] flex-wrap items-center gap-3 text-sm">
      <span class="card px-3 py-1.5">🪜 {{ me.quizRank ? `Platz ${me.quizRank} in der Hackordnung` : 'Noch nicht in der Hackordnung' }} · {{ me.correct }} richtige Tipps</span>
      <span v-if="me.ready" class="card px-3 py-1.5">🏁 Du stehst an der Startlinie</span>
      <RouterLink to="/legende" class="btn-ghost" @click="session.me && (session.me.seen = session.me.seen.filter((k) => k !== 'legend'))">📕 Die Legende nochmal</RouterLink>
      <button v-if="canNotify" class="btn-ghost" @click="enableNotifications">🔔 Bescheid geben, wenn getratscht wird</button>
    </section>
  </main>
</template>
