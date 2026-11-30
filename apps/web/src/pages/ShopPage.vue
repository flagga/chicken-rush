<script setup lang="ts">
import { EQUIPMENT_SLOTS, maxQuantity, type EquipmentItem, type EquipmentSlot } from '@chicken-rush/protocol';
import { computed, onMounted, ref } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import CornIcon from '../components/CornIcon.vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig } from '../game/data';
import { appearanceOf, buy, equip, loadout, owned, refreshLoadout, sell, statsOf } from '../loadout';
import { refreshMe } from '../session';
import { sayOnce } from '../story/say';

/**
 * The farm shop (docs/UX_PLAN.md §4): equipment on a shelf with four compartments, special items in crates of their
 * kind's colour (as in the race), your chicken in front of the mirror trying on whatever you point at.
 */
const SLOT_LABEL: Record<EquipmentSlot, { name: string; icon: string }> = {
  head: { name: 'Kopf', icon: '⛑️' },
  tail: { name: 'Schwanz', icon: '🪶' },
  legs: { name: 'Beine', icon: '🦵' },
  glasses: { name: 'Gesicht', icon: '🕶️' },
};
const KINDS = [
  { id: 'attack', label: 'Werfen', color: '#ff7a1a' },
  { id: 'defense', label: 'Schützen', color: '#29b6f6' },
  { id: 'utility', label: 'Schneller & höher', color: '#66bb6a' },
] as const;

onMounted(async () => {
  await refreshLoadout();
  sayOnce(loadout.state && loadout.state.coins === 0 && !loadout.state.inventory.length ? 'noCorn' : 'shop');
});

const s = computed(() => loadout.state);
const stats = computed(() => (s.value ? statsOf(s.value) : null));
const selected = ref<EquipmentItem | null>(null);
const hovered = ref<EquipmentItem | null>(null);
const isEquipped = (item: EquipmentItem) => s.value?.equipment[item.slot] === item.id;

/** The mirror shows the hovered (or selected) piece worn instead of the current one in its slot. */
const tryOn = computed(() => hovered.value ?? selected.value);
const mirror = computed(() => {
  if (!s.value) return null;
  const a = appearanceOf(s.value);
  const t = tryOn.value;
  if (!t) return a;
  const others = Object.entries(s.value.equipment).filter(([slot]) => slot !== t.slot).map(([, id]) => id!);
  return { ...a, equipment: [...others, t.id] };
});
const mirrorStats = computed(() => {
  if (!s.value) return null;
  const t = tryOn.value;
  if (!t) return stats.value;
  const others = Object.entries(s.value.equipment).filter(([slot]) => slot !== t.slot).map(([, id]) => id!);
  return statsOf(s.value, { equipped: [...others, t.id] });
});

async function after(ok: Promise<boolean>) {
  if (await ok) await refreshMe();
}
const buyItem = (id: string) => after(buy(id));
const sellItem = (id: string, unequip = false) => after(sell(id, 1, unequip));
function wear(item: EquipmentItem) {
  void after(equip(item.slot, isEquipped(item) ? null : item.id));
}
</script>

<template>
  <main v-if="s && stats" class="mx-auto grid max-w-7xl items-start gap-6 p-6 lg:grid-cols-[1fr_22rem]">
    <div class="min-w-0 space-y-6">
      <h1 class="place-title">🧺 Hofladen</h1>
      <p v-if="s.locked" class="rounded-xl bg-stone-200 p-3">🔒 Fensterläden zu: {{ s.locked }}</p>
      <p v-if="loadout.error" class="rounded-xl bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>

      <!-- The shelf: one compartment per slot. -->
      <section class="shelf">
        <div v-for="slot in EQUIPMENT_SLOTS" :key="slot" class="compartment">
          <div class="mb-1 text-sm font-semibold text-amber-50">{{ SLOT_LABEL[slot].icon }} {{ SLOT_LABEL[slot].name }}</div>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="item in gameConfig.equipment.filter((e) => e.slot === slot)"
              :key="item.id"
              class="ware"
              :class="{ owned: !!owned(item.id), worn: isEquipped(item), picked: selected?.id === item.id }"
              :title="item.name"
              @mouseenter="hovered = item"
              @mouseleave="hovered = null"
              @focus="hovered = item"
              @blur="hovered = null"
              @click="selected = item"
            >
              <img :src="`/art/icons/icon_${item.id}.png`" :alt="item.name" class="h-14 w-14" />
              <span class="price-tag"><template v-if="owned(item.id)">{{ isEquipped(item) ? '✔ an' : 'deins' }}</template><template v-else><CornIcon /> {{ item.price }}</template></span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <aside class="min-w-0 space-y-4 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 lg:row-span-2">
      <div class="shop-mirror">
        <ChickenPreview v-if="mirror" :appearance="mirror" />
      </div>
      <div v-if="selected" class="card space-y-2 p-4">
        <div class="flex items-center gap-3">
          <img :src="`/art/icons/icon_${selected.id}.png`" :alt="selected.name" class="h-12 w-12" />
          <div>
            <div class="text-lg font-semibold">{{ selected.name }}</div>
            <div class="text-sm text-stone-600">{{ selected.description }}</div>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button v-if="!owned(selected.id)" :disabled="!!s.locked || loadout.busy || s.coins < selected.price" class="btn" @click="buyItem(selected.id)">Kaufen · <CornIcon /> {{ selected.price }}</button>
          <template v-else>
            <button :disabled="!!s.locked || loadout.busy" class="btn" :class="{ 'btn-green': !isEquipped(selected) }" @click="wear(selected)">{{ isEquipped(selected) ? 'Ablegen' : 'Anziehen' }}</button>
            <button :disabled="!!s.locked || loadout.busy" class="btn-ghost" @click="sellItem(selected.id, isEquipped(selected))">↩ Zurückgeben (+{{ selected.price }})</button>
          </template>
        </div>
      </div>
      <StatsPanel v-if="mirrorStats" :stats="mirrorStats" />
    </aside>
    <!-- The crates: special items for the race, in their kind's colour. -->
    <section class="crate-grid grid min-w-0 gap-4 lg:col-start-1">
      <div v-for="kind in KINDS" :key="kind.id" class="crate" :style="{ '--kind': kind.color }">
        <div class="crate-label">{{ kind.label }}</div>
        <div v-for="item in gameConfig.specialItems.filter((i) => i.category === kind.id)" :key="item.id" class="flex items-center gap-2 border-t border-black/10 py-2 first-of-type:border-0">
          <img :src="`/art/icons/icon_${item.id}.png`" :alt="item.name" class="h-12 w-12" />
          <div class="min-w-0 flex-1">
            <div class="font-semibold leading-tight">{{ item.name }}</div>
            <div class="text-xs text-stone-600">{{ item.description }}</div>
            <div class="text-sm"><CornIcon /> {{ item.price }}</div>
          </div>
          <div class="flex flex-col items-center">
            <button :disabled="!!s.locked || loadout.busy || s.coins < item.price || owned(item.id) >= maxQuantity(gameConfig, item)" class="btn btn-sm h-8 w-9 !px-0" :aria-label="`${item.name} kaufen`" @click="buyItem(item.id)">+</button>
            <span class="text-lg font-bold tabular-nums">×{{ owned(item.id) }}</span>
            <button :disabled="!!s.locked || loadout.busy || !owned(item.id)" class="btn-ghost h-7 w-9 !p-0" :aria-label="`${item.name} zurückgeben`" @click="sellItem(item.id)">−</button>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.shelf {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: 1fr;
  min-height: min(30vw, 21rem);
  border-radius: 0.8rem;
  background: #6a3d2b url("/art/hub/shop_shelf.png") center / 100% 100% no-repeat;
  padding: 4% 4.5%;
  gap: 1.25rem min(5%, 2rem);
}
.compartment {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0.3rem 0.35rem;
}
.ware {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.3rem 0.3rem 0;
  border-radius: 0.6rem;
  transition: transform 0.12s;
}
.ware:hover {
  transform: translateY(-4px) rotate(-2deg);
}
.ware.picked {
  background: rgb(255 255 255 / 0.25);
  outline: 3px solid #ffc83d;
}
.ware.owned img {
  filter: drop-shadow(0 0 6px #fff);
}
.price-tag {
  margin-top: 0.15rem;
  padding: 0 0.4rem;
  border: 2px solid var(--color-ink);
  border-radius: 0.4rem;
  background: #fff8e7;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  transform: rotate(-3deg);
}
.ware.worn .price-tag {
  background: #a5d6a7;
}
.crate-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
}
.crate {
  padding: 0.75rem;
  min-width: 0;
  border: 3px solid var(--color-ink);
  border-radius: 0.8rem;
  background: linear-gradient(#fff5df66, #fff5df66),
    url("/art/hub/shop_crate.png") center / 100% 100%;
  box-shadow: 0 4px 0 var(--color-ink), inset 0 0 0 5px var(--kind);
}
.crate-label {
  display: inline-block;
  margin-bottom: 0.25rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  background: var(--kind);
  color: var(--color-ink);
  font-weight: 700;
}
.shop-mirror {
  padding: 0.6rem;
  border: 8px solid #b07a3c;
  border-radius: 1.25rem;
  background: #d7ecfa;
  box-shadow: 0 5px 0 #7a4520;
}
@media (max-width: 36rem) {
  .ware {
    padding-inline: 0.2rem;
  }
  .ware img {
    width: 2.625rem;
    height: 2.625rem;
  }
  .price-tag {
    padding-inline: 0.18rem;
  }
}
</style>
