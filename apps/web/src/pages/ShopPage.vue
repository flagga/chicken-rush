<script setup lang="ts">
import { EQUIPMENT_SLOTS, maxQuantity, type EquipmentItem, type EquipmentSlot } from '@chicken-rush/protocol';
import { computed, onMounted } from 'vue';
import ChickenPreview from '../components/ChickenPreview.vue';
import StatsPanel from '../components/StatsPanel.vue';
import { gameConfig } from '../game/data';
import { appearanceOf, buy, equip, loadout, owned, refreshLoadout, sell, statsOf } from '../loadout';

const SLOT_LABEL: Record<EquipmentSlot, string> = { head: 'Helm', tail: 'Schwanzfedern', legs: 'Beine', glasses: 'Brille' };
/** The three kinds of special items in their colours (same as in the game: attack orange, defense blue, utility green). */
const KINDS = [
  { id: 'attack', label: 'Angreifen – werfen', color: '#e8650f' },
  { id: 'defense', label: 'Verteidigen', color: '#1e96d6' },
  { id: 'utility', label: 'Schneller & höher', color: '#4a9d4e' },
] as const;
onMounted(refreshLoadout);

const s = computed(() => loadout.state);
const stats = computed(() => (s.value ? statsOf(s.value) : null));
const isEquipped = (item: EquipmentItem) => s.value?.equipment[item.slot] === item.id;

/** What changes if this item were worn instead of the current one in its slot. */
function preview(item: EquipmentItem): string {
  if (!s.value || !stats.value) return '';
  const others = Object.entries(s.value.equipment).filter(([slot]) => slot !== item.slot).map(([, id]) => id!);
  const next = statsOf(s.value, { equipped: [...others, item.id] });
  const parts: string[] = [];
  if (Math.round(next.speed) !== Math.round(stats.value.speed)) parts.push(`Tempo ${Math.round(stats.value.speed)} → ${Math.round(next.speed)}`);
  if (Math.round(next.jumpHeight) !== Math.round(stats.value.jumpHeight)) parts.push(`Sprung ${Math.round(stats.value.jumpHeight)} → ${Math.round(next.jumpHeight)} px`);
  if (Math.round(next.wingPower * 100) !== Math.round(stats.value.wingPower * 100)) parts.push(`Flügel ${Math.round(stats.value.wingPower * 100)} → ${Math.round(next.wingPower * 100)} %`);
  return parts.join(' · ');
}

async function sellEquipment(item: EquipmentItem) {
  if (isEquipped(item) && !confirm(`${item.name} ist angelegt. Ablegen und für ${item.price} Coins zurückgeben?`)) return;
  await sell(item.id, 1, isEquipped(item));
}
</script>

<template>
  <main v-if="s && stats" class="mx-auto grid max-w-5xl gap-4 p-4 lg:grid-cols-[1fr_18rem]">
    <div class="space-y-4">
      <div class="flex items-baseline justify-between">
        <h1 class="text-2xl font-bold">Shop</h1>
        <span class="text-xl font-bold tabular-nums"><img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ s.coins }}</span>
      </div>
      <p class="text-sm text-stone-600">Alles ist bis zum Rennstart zum vollen Preis zurückgebbar. Pro Slot ist ein Teil angelegt.</p>
      <p v-if="!s.locked && s.coins === 0 && !s.inventory.length" class="card bg-amber-50 p-3 text-sm">
        Noch keine Coins? Die gibt es im <RouterLink to="/quiz" class="font-semibold underline">Quiz</RouterLink>: 100 pro richtigem Tipp, 200 für jede abgeschlossene Runde.
      </p>
      <p v-if="s.locked" class="rounded bg-stone-200 p-2 text-sm">🔒 {{ s.locked }}</p>
      <p v-if="loadout.error" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ loadout.error }}</p>

      <section v-for="slot in EQUIPMENT_SLOTS" :key="slot" class="card p-3">
        <h2 class="mb-2 font-semibold">{{ SLOT_LABEL[slot] }}</h2>
        <div v-for="item in gameConfig.equipment.filter((e) => e.slot === slot)" :key="item.id" class="flex flex-wrap items-center gap-3 border-t border-amber-100 py-2 first:border-0">
          <img :src="`/art/icons/icon_${item.id}.png`" :alt="item.name" class="item-icon" />
          <div class="min-w-0 flex-1">
            <div class="font-semibold">{{ item.name }} <span v-if="isEquipped(item)" class="text-xs font-normal text-green-700">angelegt</span></div>
            <div class="text-sm text-stone-600">{{ item.description }}</div>
            <div v-if="preview(item) && !isEquipped(item)" class="text-xs text-amber-700">{{ preview(item) }}</div>
          </div>
          <span class="w-20 text-right tabular-nums"><img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ item.price }}</span>
          <template v-if="!owned(item.id)">
            <button :disabled="!!s.locked || loadout.busy || s.coins < item.price" class="w-28 btn btn-sm" @click="buy(item.id)">Kaufen</button>
          </template>
          <template v-else>
            <button v-if="!isEquipped(item)" :disabled="!!s.locked || loadout.busy" class="w-28 btn btn-sm btn-green" @click="equip(item.slot, item.id)">Anlegen</button>
            <button v-else :disabled="!!s.locked || loadout.busy" class="w-28 btn-ghost text-sm" @click="equip(item.slot, null)">Ablegen</button>
            <button :disabled="!!s.locked || loadout.busy" class="btn-ghost text-sm" @click="sellEquipment(item)">Zurückgeben</button>
          </template>
        </div>
      </section>

      <section class="card p-3">
        <h2 class="mb-1 font-semibold">Spezialitems</h2>
        <p class="mb-2 text-sm text-stone-600">Im Rennen mit den Tasten 1–5, jedes Stück einmal. Im Training testest du sie mit einer Kopie.</p>
        <template v-for="kind in KINDS" :key="kind.id">
          <h3 class="mt-3 mb-1 text-sm font-semibold uppercase tracking-wide" :style="{ color: kind.color }">{{ kind.label }}</h3>
          <div v-for="item in gameConfig.specialItems.filter((i) => i.category === kind.id)" :key="item.id" class="flex flex-wrap items-center gap-3 rounded-lg border-l-4 py-2 pl-2" :style="{ borderColor: kind.color }">
            <img :src="`/art/icons/icon_${item.id}.png`" :alt="item.name" class="item-icon" />
            <div class="min-w-0 flex-1">
              <div class="font-semibold">{{ item.name }}</div>
              <div class="text-sm text-stone-600">{{ item.description }}</div>
            </div>
            <span class="w-20 text-right tabular-nums"><img src="/art/ui/ui_coin.png" class="coin" alt="Coins" /> {{ item.price }}</span>
            <button :disabled="!!s.locked || loadout.busy || !owned(item.id)" class="btn-ghost h-8 w-8 !p-0" @click="sell(item.id)">−</button>
            <span class="w-6 text-center tabular-nums">{{ owned(item.id) }}</span>
            <button :disabled="!!s.locked || loadout.busy || s.coins < item.price || owned(item.id) >= maxQuantity(gameConfig, item)" class="btn btn-sm h-8 w-8 !px-0" @click="buy(item.id)">+</button>
          </div>
        </template>
      </section>
    </div>
    <aside class="space-y-4">
      <ChickenPreview :appearance="appearanceOf(s)" />
      <StatsPanel :stats="stats" />
      <RouterLink to="/fitness" class="block card card-link p-3 text-sm">🏋️ Zum Fitnessstudio</RouterLink>
      <RouterLink to="/training" class="block card card-link p-3 text-sm">🏃 Build im Training testen</RouterLink>
    </aside>
  </main>
</template>
