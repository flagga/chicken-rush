<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { cluck, sfx } from '../audio';
import ChickenPreview from '../components/ChickenPreview.vue';
import LookEditor from '../components/LookEditor.vue';
import { loadout, refreshLoadout, saveProfile } from '../loadout';
import { markSeen, refreshMe, session } from '../session';
import { hasArt } from '../story/art';
import { sayOnce } from '../story/say';

/**
 * Hatching (docs/UX_PLAN.md §4): the egg wobbles and cracks, a chick stands there; you pick feathers, hairstyle and
 * a name, "Fertig geschlüpft!" shakes off the shell and leads on to the stall book.
 */
const router = useRouter();
/** Bound at runtime: the strip may not be delivered yet. */
const HATCH_STRIP = '/art/fx/fx_egg_hatch_6f.png';
const stage = ref<'egg' | 'cracking' | 'chick'>('egg');
const draft = reactive({ chickenName: '', color: 'white', hair: 'comb' });
const busy = ref(false);

onMounted(async () => {
  await refreshLoadout();
  const p = loadout.state?.profile;
  if (p) Object.assign(draft, p);
  setTimeout(crack, 900);
});

function crack() {
  if (stage.value !== 'egg') return;
  stage.value = 'cracking';
  sfx('egg_splat', { volume: 0.4 });
  setTimeout(() => {
    stage.value = 'chick';
    cluck(0.8);
    sayOnce('hatch');
  }, 900);
}

async function done() {
  busy.value = true;
  if (await saveProfile({ ...draft })) {
    markSeen('hatched');
    await refreshMe();
    sfx('bok_happy', { volume: 0.8 });
    await router.replace(session.me?.questionnaireSubmitted ? '/' : '/stallbuch');
  }
  busy.value = false;
}
</script>

<template>
  <main class="mx-auto grid max-w-5xl items-start gap-6 p-6 lg:grid-cols-[1fr_22rem]">
    <section class="relative">
      <h1 class="place-title mb-3">🐣 {{ stage === 'chick' ? 'Geschlüpft!' : 'Da wackelt was …' }}</h1>
      <div class="relative">
        <ChickenPreview :appearance="{ color: draft.color, hair: draft.hair, equipment: [] }" :class="stage === 'chick' ? 'pop-in' : 'invisible'" />
        <!-- The egg on top until it cracks open (drawn strip fx_egg_hatch_6f once delivered). -->
        <div v-if="stage !== 'chick'" class="absolute inset-0 flex items-end justify-center pb-10" @click="crack">
          <div v-if="hasArt('fx/fx_egg_hatch_6f')" class="hatch-strip" :class="{ play: stage === 'cracking' }" :style="{ backgroundImage: `url(${HATCH_STRIP})` }" />
          <div v-else class="hatch-egg" :class="stage === 'cracking' ? 'cracking' : 'wobble'">
            <span class="half top" /><span class="half bottom" />
          </div>
        </div>
        <!-- Bits of shell still lying around the chick. -->
        <div v-if="stage === 'chick'" class="shell-bits pointer-events-none absolute inset-x-0 bottom-6 flex justify-center gap-24">
          <template v-if="hasArt('ui/ui_egg_hatched')">
            <img src="/art/ui/ui_egg_hatched.png" alt="" class="h-16 -rotate-12" />
            <img src="/art/ui/ui_egg_hatched.png" alt="" class="h-12 rotate-[20deg] scale-x-[-1]" />
          </template>
          <template v-else><span class="bit" /><span class="bit flip" /></template>
        </div>
      </div>
    </section>
    <aside v-if="stage === 'chick'" class="pop-in space-y-4">
      <LookEditor v-model="draft" :disabled="busy" />
      <p v-if="loadout.error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>
      <button class="btn w-full text-xl" :disabled="busy || !draft.chickenName.trim()" @click="done">Fertig geschlüpft! 🐥</button>
    </aside>
  </main>
</template>

<style scoped>
.hatch-egg {
  position: relative;
  width: 11rem;
  height: 14rem;
}
.hatch-egg .half {
  position: absolute;
  left: 0;
  width: 100%;
  height: 100%;
  border: 4px solid var(--color-ink);
  border-radius: 50% 50% 46% 46% / 60% 60% 40% 40%;
  background: radial-gradient(circle at 32% 28%, #fff 0 14%, transparent 15%), linear-gradient(#fffaf0, #f1dfbf);
}
.hatch-egg .top {
  clip-path: polygon(0 0, 100% 0, 100% 46%, 86% 52%, 72% 44%, 58% 54%, 44% 44%, 30% 54%, 16% 44%, 0 52%);
  transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.6s 0.3s;
}
.hatch-egg .bottom {
  clip-path: polygon(0 52%, 16% 44%, 30% 54%, 44% 44%, 58% 54%, 72% 44%, 86% 52%, 100% 46%, 100% 100%, 0 100%);
  transition: opacity 0.5s 0.4s;
}
.hatch-egg.cracking .top {
  transform: translate(-30px, -90px) rotate(-35deg);
  opacity: 0;
}
.hatch-egg.cracking .bottom {
  opacity: 0;
}
.hatch-strip {
  width: 256px;
  height: 256px;
  background-position: 0 0;
  background-size: 600% 100%;
}
.hatch-strip.play {
  animation: hatch-frames 0.9s steps(5) forwards;
}
@keyframes hatch-frames {
  to {
    background-position: 100% 0;
  }
}
.shell-bits .bit {
  width: 3.5rem;
  height: 1.6rem;
  border: 3px solid var(--color-ink);
  border-top: 0;
  border-radius: 0 0 50% 50% / 0 0 100% 100%;
  background: #fff6e4;
  clip-path: polygon(0 30%, 20% 0, 40% 30%, 60% 0, 80% 30%, 100% 0, 100% 100%, 0 100%);
}
.shell-bits .bit.flip {
  transform: rotate(14deg);
}
</style>
