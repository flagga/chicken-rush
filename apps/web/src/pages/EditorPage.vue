<script setup lang="ts">
import { HIDE_HAIR, resolveItem } from '@chicken-rush/protocol';
import { computed, onMounted, reactive, watch } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import LookEditor from '../components/LookEditor.vue';
import { asLoadout, loadout, refreshLoadout, saveProfile } from '../loadout';
import { chickenAssets } from '../game/rig/chicken-assets';
import { refreshMe } from '../session';
import { sayOnce } from '../story/say';

/** The mirror (docs/UX_PLAN.md §4): feathers, hairstyle and name, free of charge; worn equipment shows on the chicken. */
const draft = reactive({ chickenName: '', color: 'white', hair: 'comb' });
let saved = '';

onMounted(async () => {
  await refreshLoadout();
  sayOnce('mirror');
});
watch(
  () => loadout.state?.profile,
  (p) => {
    if (!p) return;
    Object.assign(draft, p);
    saved = JSON.stringify(draft);
  },
  { immediate: true },
);

const dirty = computed(() => JSON.stringify(draft) !== saved);
const appearance = computed(() => ({ color: draft.color, hair: draft.hair, equipment: loadout.state ? asLoadout(loadout.state).equipped : [] }));
const hairHidden = computed(() => appearance.value.equipment.some((id) => resolveItem(chickenAssets.equipment, id)?.hides.includes(HIDE_HAIR)));

async function save() {
  if (await saveProfile({ ...draft })) {
    saved = JSON.stringify(draft);
    await refreshMe();
  }
}
</script>

<template>
  <main v-if="loadout.state" class="mx-auto grid max-w-5xl items-start gap-6 p-6 lg:grid-cols-[1fr_22rem]">
    <section>
      <h1 class="place-title mb-3">🪞 Spiegel</h1>
      <div class="mirror">
        <ChickenPreview :appearance="appearance" />
      </div>
    </section>
    <aside class="space-y-4">
      <p v-if="loadout.state.locked" class="rounded-xl bg-stone-200 p-2 text-sm">🔒 {{ loadout.state.locked }}</p>
      <LookEditor v-model="draft" :disabled="loadout.busy || !!loadout.state.locked" :hair-hidden="hairHidden" />
      <p v-if="loadout.error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>
      <button :disabled="!dirty || loadout.busy || !!loadout.state.locked" class="btn w-full text-lg" @click="save">So bleibt’s!</button>
    </aside>
  </main>
</template>

<style scoped>
.mirror {
  padding: 1rem;
  border: 10px solid #b07a3c;
  border-radius: 50% 50% 1.5rem 1.5rem / 30% 30% 1.5rem 1.5rem;
  background: linear-gradient(135deg, #e6f4ff, #c9e3f5);
  box-shadow: inset 0 0 0 3px #7a4520, 0 6px 0 #7a4520;
}
</style>
