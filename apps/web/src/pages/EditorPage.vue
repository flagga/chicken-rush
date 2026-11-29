<script setup lang="ts">
import { computed, onMounted, reactive, watch } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import { gameConfig } from '../game/data';
import { asLoadout, loadout, refreshLoadout, saveProfile } from '../loadout';

const c = gameConfig.cosmetics;
const draft = reactive({ chickenName: '', color: c.colors[0]!.id, hair: c.hairstyles[0]!.id, accessories: [] as string[] });
let saved = '';

onMounted(refreshLoadout);
watch(
  () => loadout.state?.profile,
  (p) => {
    if (!p) return;
    Object.assign(draft, { ...p, accessories: [...p.accessories] });
    saved = JSON.stringify(draft);
  },
  { immediate: true },
);

const dirty = computed(() => JSON.stringify(draft) !== saved);
const appearance = computed(() => ({ color: draft.color, hair: draft.hair, accessories: draft.accessories, equipment: loadout.state ? asLoadout(loadout.state).equipped : [] }));
const hidden = computed(() => {
  const zones = new Set(appearance.value.equipment.flatMap((id) => gameConfig.equipment.find((e) => e.id === id)?.zones ?? []));
  return draft.accessories.filter((id) => zones.has(c.accessories.find((a) => a.id === id)!.zone));
});

function toggle(id: string) {
  const i = draft.accessories.indexOf(id);
  if (i >= 0) draft.accessories.splice(i, 1);
  else if (draft.accessories.length < c.maxAccessories) draft.accessories.push(id);
}

async function save() {
  if (await saveProfile({ ...draft, accessories: [...draft.accessories] })) saved = JSON.stringify(draft);
}
</script>

<template>
  <main v-if="loadout.state" class="mx-auto grid max-w-4xl gap-4 p-4 md:grid-cols-[1fr_15rem]">
    <div class="space-y-4">
      <h1 class="text-2xl font-bold">Huhn gestalten</h1>
      <p class="text-sm text-stone-600">Alles hier ist kostenlos. Gekaufte Ausrüstung siehst du automatisch am Huhn.</p>
      <p v-if="loadout.state.locked" class="rounded bg-stone-200 p-2 text-sm">🔒 {{ loadout.state.locked }}</p>
      <p v-if="loadout.error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>

      <label class="block rounded border border-amber-200 bg-white p-3">
        <span class="font-semibold">Name deines Huhns</span>
        <input v-model="draft.chickenName" :maxlength="c.maxChickenNameLength" class="mt-1 w-full rounded border px-2 py-1" placeholder="z. B. Cluck Norris" />
      </label>

      <section class="rounded border border-amber-200 bg-white p-3">
        <h2 class="mb-2 font-semibold">Farbe</h2>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="col in c.colors"
            :key="col.id"
            :title="col.label"
            class="h-9 w-9 rounded-full border-2"
            :class="draft.color === col.id ? 'border-stone-800' : 'border-stone-200'"
            :style="{ background: col.hex }"
            @click="draft.color = col.id"
          />
        </div>
      </section>

      <section class="rounded border border-amber-200 bg-white p-3">
        <h2 class="mb-2 font-semibold">Frisur</h2>
        <div class="flex flex-wrap gap-2">
          <button v-for="h in c.hairstyles" :key="h.id" class="rounded border px-3 py-1" :class="draft.hair === h.id ? 'border-amber-500 bg-amber-100 font-semibold' : ''" @click="draft.hair = h.id">{{ h.label }}</button>
        </div>
      </section>

      <section class="rounded border border-amber-200 bg-white p-3">
        <h2 class="mb-2 font-semibold">Accessoires <span class="text-sm font-normal text-stone-500">(bis zu {{ c.maxAccessories }})</span></h2>
        <div class="flex flex-wrap gap-2">
          <button v-for="a in c.accessories" :key="a.id" class="rounded border px-3 py-1" :class="draft.accessories.includes(a.id) ? 'border-amber-500 bg-amber-100 font-semibold' : ''" @click="toggle(a.id)">{{ a.label }}</button>
        </div>
        <p v-if="hidden.length" class="mt-2 text-xs text-stone-500">Wird von deiner Ausrüstung verdeckt: {{ hidden.map((id) => c.accessories.find((a) => a.id === id)!.label).join(', ') }}</p>
      </section>

      <button :disabled="!dirty || loadout.busy || !!loadout.state.locked" class="rounded bg-amber-500 px-4 py-2 font-semibold text-white disabled:opacity-40" @click="save">Speichern</button>
    </div>
    <aside><ChickenPreview :appearance="appearance" /></aside>
  </main>
</template>
