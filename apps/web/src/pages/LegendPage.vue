<script setup lang="ts">
import Phaser from 'phaser';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { sfx } from '../audio';
import OmaPortrait from '../components/OmaPortrait.vue';
import { LegendScene, MAP_STATIONS } from '../game/story/LegendScene';
import { STAGE } from '../game/story/stage';
import { hasSeen, markSeen, refreshCoop, session } from '../session';
import { hasArt } from '../story/art';
import type { OmaPose } from '../story/oma';
import { typewriter, type Typing } from '../story/typewriter';

/**
 * The legend of the Golden Chicken (docs/STORY.md, Prolog): six pages, read out by Oma Gertrude in chicken speech.
 * Click, Space or → turns the page; "Überspringen" always works. Shown once, then the egg hatches.
 */
const router = useRouter();
const mapDescription = `Streckenkarte: ${MAP_STATIONS.map(({ label }) => label).join(', ')}. Über Heldinnen fliegen zwei Heldinnen um die Häuser.`;
const host = ref<HTMLDivElement>();
const page = ref(0);
const shown = ref('');
const talking = ref(false);
const others = ref(0);
let game: Phaser.Game | undefined;
let scene: LegendScene | undefined;
let typing: Typing | null = null;
let leaving = false;

const name = computed(() => session.me?.name ?? 'Küken');
const PAGES = computed<Array<{ text: string; pose: OmaPose }>>(() => [
  { pose: 'talk', text: 'Es war einmal ein Stall. Nicht irgendein Stall – der Cyberhouse-Stall.' },
  {
    pose: 'happy',
    text: `Hier wohnen die fleißigsten Hühner der Welt. ${others.value === 0 ? 'Noch ist es ganz still, du bist eines der ersten.' : others.value === 1 ? 'Eines von ihnen ist schon da.' : `${others.value} von ihnen sind schon da.`} Tagsüber picken sie auf Tastaturen. Abends gackern sie übereinander.`,
  },
  { pose: 'surprised', text: 'Und jedes Jahr zu Weihnachten erwacht eine alte Legende: die Legende vom Goldenen Huhn.' },
  { pose: 'talk', text: 'Wer als Erstes einmal um die ganze Welt läuft und zurück ins Goldene Nest springt, ist ein ganzes Jahr lang das Goldene Huhn.' },
  { pose: 'wink', text: 'Aber psst: Schnell sein allein reicht nicht. Nur wer seine Stallgenossen wirklich kennt, verdient genug Körner für Training und Ausrüstung. Ich muss es wissen. Ich war es selbst einmal.' },
  { pose: 'talk', text: 'Und genau heute Nacht … wackelt im Stroh ein kleines Ei.' },
]);
const current = computed(() => PAGES.value[page.value - 1]);

function read(n: number) {
  page.value = n;
  scene?.show(n);
  typing?.stop();
  shown.value = '';
  talking.value = true;
  typing = typewriter(PAGES.value[n - 1]!.text, (t) => (shown.value = t), { onDone: () => (talking.value = false) });
}

function advance() {
  if (leaving || !page.value) return;
  if (typing && !typing.done) return typing.skip();
  if (page.value < PAGES.value.length) {
    sfx('ui_click', { volume: 0.4 });
    return read(page.value + 1);
  }
  hatch();
}

function hatch() {
  if (leaving) return;
  leaving = true;
  scene?.crack();
  sfx('egg_splat', { volume: 0.5 });
  markSeen('legend');
  setTimeout(() => void router.replace(hasSeen('hatched') ? '/' : '/schluepfen'), 1100);
}

function skip() {
  if (leaving) return;
  leaving = true;
  markSeen('legend');
  void router.replace(hasSeen('hatched') ? '/' : '/schluepfen');
}

function key(e: KeyboardEvent) {
  if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') {
    e.preventDefault();
    advance();
  } else if (e.key === 'Escape') skip();
}

onMounted(async () => {
  const coop = await refreshCoop().catch(() => []);
  const sleepers = coop.filter((c) => !c.me);
  others.value = sleepers.length;
  const drawn = [1, 2, 3, 4, 6].filter((n) => hasArt(n === 2 ? 'story/story_2_bg' : `story/story_${n}`));
  const mapFliers = ['story/map_hero_teal', 'story/map_hero_red'].filter(hasArt);
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: STAGE.width, height: STAGE.height, banner: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH } });
  game.events.once('legend-ready', () => {
    scene = game!.scene.getScene('legend') as LegendScene;
    read(1);
  });
  game.scene.add('legend', LegendScene, true, {
    setup: { sleepers: sleepers.map((c) => ({ color: c.color, hair: c.hair, equipment: [] })), name: name.value, drawn, drawnEgg: hasArt('ui/ui_egg'), mapFliers },
  });
  window.addEventListener('keydown', key);
});
onUnmounted(() => {
  window.removeEventListener('keydown', key);
  typing?.stop();
  game?.destroy(true);
});
</script>

<template>
  <main class="relative flex h-screen flex-col bg-[#1d1b3a] select-none" @click="advance">
    <div ref="host" class="min-h-0 flex-1" :role="page === 4 ? 'img' : undefined" :aria-label="page === 4 ? mapDescription : undefined" />
    <!-- Page 5: Oma herself, big in the middle of the picture. -->
    <Transition name="oma">
      <OmaPortrait v-if="page === 5" pose="wink" :talking="talking" class="pointer-events-none absolute top-[12%] left-1/2 h-[55%] w-[40%] -translate-x-1/2" />
    </Transition>
    <button class="absolute top-4 right-4 rounded-full bg-black/40 px-4 py-1.5 text-white hover:bg-black/60" @click.stop="skip">Überspringen ⏭</button>
    <div v-if="current" class="pointer-events-none absolute inset-x-0 bottom-6 mx-auto flex max-w-4xl items-end gap-3 px-4">
      <OmaPortrait v-if="page !== 5" :pose="current.pose" :talking="talking" class="h-32 w-32 shrink-0" />
      <div class="speech card mb-4 flex-1 px-6 py-4 text-2xl leading-snug">
        <span>{{ shown }}</span><span class="invisible">{{ current.text.slice(shown.length) }}</span>
        <div class="mt-2 flex items-center justify-between text-sm text-stone-400">
          <span class="flex gap-1.5">
            <span v-for="n in PAGES.length" :key="n" class="h-2.5 w-2.5 rounded-full" :class="n <= page ? 'bg-amber-500' : 'bg-stone-300'" />
          </span>
          <span>{{ talking ? '' : page < PAGES.length ? '▸ weiter' : '▸ Knacks!' }}</span>
        </div>
      </div>
    </div>
  </main>
</template>
