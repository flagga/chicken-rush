<script setup lang="ts">
import Phaser from 'phaser';
import { AnimationSetSchema, EQUIPMENT_SLOTS, EquipmentVisualsSchema, RigSchema, textureList, validateChickenAssets, type ChickenAssets, type EquipmentSlot, type ResolvedLayer } from '@chicken-rush/protocol';
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import { colorHex } from '../game/appearance';
import { gameConfig } from '../game/data';
import { AssetLabScene, type DragMode } from '../game/rig/AssetLabScene';
import { CHICKEN_ATLAS, OVERRIDE_PREFIX, type LayerView } from '../game/rig/ChickenRig';
import { chickenAssets, cloneAssets } from '../game/rig/chicken-assets';

/**
 * Asset preview for the modular chicken (dev tool). Edits work on a copy of the asset files; export the JSON and
 * commit it to assets/chicken/ to make them permanent. PNG replacements are preview-only.
 */

const host = ref<HTMLDivElement>();
const scene = shallowRef<AssetLabScene>();
const assets = shallowRef<ChickenAssets>(cloneAssets());
const version = ref(0); // bumped after every edit so lists and inputs re-read the plain (non-reactive) data
// Item layers are resolved copies of their template: every edit is written back as the item's adjustment.
const bump = () => {
  scene.value?.rig.layers.forEach((l) => l.commit?.());
  version.value++;
};
let game: Phaser.Game | undefined;

const SLOT_LABEL: Record<EquipmentSlot, string> = { head: 'Helm', tail: 'Schwanzfedern', legs: 'Beine', glasses: 'Brille' };
const look = reactive({
  slots: Object.fromEntries(EQUIPMENT_SLOTS.map((s) => [s, ''])) as Record<EquipmentSlot, string>,
  hair: 'comb',
  color: 'white' as string | null,
  customColor: '#f4a261',
});
const anim = reactive({ name: 'idle', paused: false, timeScale: 1, velocity: 1, time: 0 });
const view = reactive({ zoom: 1, dragMode: 'offset' as DragMode, overlays: { canvasFrame: true, collider: true, pivots: true, attachments: true, bones: false } });
const message = ref('');
const overridden = ref<string[]>([]);
const sizeWarnings = ref<string[]>([]);

onMounted(() => {
  game = new Phaser.Game({ type: Phaser.WEBGL, parent: host.value, width: 760, height: 640, banner: false, scene: [] });
  // Phaser starts scenes asynchronously: the scene reports back once it is created.
  game.scene.add('asset-lab', AssetLabScene, true, {
    assets: assets.value,
    collider: gameConfig.physics.collider,
    onReady: (s: AssetLabScene) => {
      scene.value = s;
      s.onEdited = bump;
      applyLook();
      applyView();
      s.rig.play(anim.name, true);
      bump();
    },
  });
  window.addEventListener('keydown', onKey);
  timer = setInterval(() => {
    if (scene.value) anim.time = Math.round((scene.value.rig.elapsed % (scene.value.rig.animation?.duration ?? 1)) * 100) / 100;
  }, 100);
});
let timer: ReturnType<typeof setInterval> | undefined;
onUnmounted(() => {
  window.removeEventListener('keydown', onKey);
  clearInterval(timer);
  game?.destroy(true);
});

function applyLook() {
  const s = scene.value;
  if (!s) return;
  const color = look.color === null ? null : look.color === 'custom' ? parseInt(look.customColor.slice(1), 16) : colorHex(gameConfig, look.color);
  s.rig.setAppearance({ color, hair: look.hair || null, items: Object.values(look.slots).filter(Boolean) });
  bump();
}
watch(look, applyLook, { deep: true });

function applyView() {
  const s = scene.value;
  if (!s) return;
  s.zoom = view.zoom;
  s.dragMode = view.dragMode;
  Object.assign(s.overlays, view.overlays);
  s.layout();
}
watch(view, applyView, { deep: true });

watch(
  () => [anim.name, anim.paused, anim.timeScale, anim.velocity] as const,
  ([name, paused, timeScale, velocity], old) => {
    const r = scene.value?.rig;
    if (!r) return;
    if (!old || name !== old[0]) r.play(name, true);
    r.paused = paused;
    r.timeScale = timeScale;
    r.speed = r.animation?.speedFromVelocity ? velocity : 1;
  },
);
function scrub(t: number) {
  const r = scene.value?.rig;
  if (!r) return;
  r.elapsed = t;
  r.update(0);
}
function restart() {
  scene.value?.rig.play(anim.name, true);
}

// ---- layers and selection
const layers = computed<LayerView[]>(() => {
  void version.value;
  return scene.value ? [...scene.value.rig.layers].sort((a, b) => b.def.z - a.def.z) : [];
});
const selectedKey = ref<string | null>(null);
watch(selectedKey, (k) => {
  if (scene.value) scene.value.selectedKey = k;
});
const selected = computed(() => {
  void version.value;
  return layers.value.find((l) => l.key === selectedKey.value) ?? null;
});
const selectedPart = computed(() => (selected.value?.kind === 'part' ? assets.value.rig.parts.find((p) => p.id === selected.value!.owner) ?? null : null));
const selectedBone = computed(() => (selected.value ? assets.value.rig.bones.find((b) => b.id === selected.value!.bone) ?? null : null));
const selectedAttachment = computed(() => {
  const def = selected.value?.def as { attach?: string } | undefined;
  return def?.attach ? assets.value.rig.attachments.find((a) => a.id === def.attach) ?? null : null;
});

/** Generic numeric edit on the live asset objects; z changes re-sort, attachment/pivot changes rebuild. */
function setNum(target: Record<string, unknown>, path: string, value: string, mode: 'live' | 'sort' | 'rebuild' = 'live') {
  const n = Number(value);
  if (!Number.isFinite(n)) return;
  const keys = path.split('.');
  let obj = target as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) {
    obj[k] ??= { x: 0, y: 0 };
    obj = obj[k] as Record<string, unknown>;
  }
  obj[keys.at(-1)!] = n;
  if (mode === 'sort') scene.value?.rig.sortLayers();
  if (mode === 'rebuild') scene.value?.rig.rebuild();
  bump();
}
function toggleLayer(l: LayerView) {
  l.hiddenByUser = !l.hiddenByUser;
  bump();
}
function resetPivot() {
  if (!selectedPart.value) return;
  delete selectedPart.value.pivot;
  scene.value?.rig.rebuild();
  bump();
}
function setAttach(value: string) {
  const sel = selected.value;
  const def = sel?.def as { attach?: string } | undefined;
  if (!sel || !def) return;
  // Item layers attach where their template says, for every item of the slot.
  const tl = sel.kind === 'item' ? templateLayer(sel) : undefined;
  if (tl) tl.attach = value as typeof tl.attach;
  else def.attach = value;
  scene.value?.rig.rebuild();
  bump();
}

/** Template layer behind an item layer (key `item:<itemId>:<layerKey>`). */
function templateLayer(l: LayerView) {
  const item = assets.value.equipment.items[l.owner];
  return item ? assets.value.equipment.templates[item.template]?.layers.find((t) => t.key === (l.def as ResolvedLayer).key) : undefined;
}
const selectedTemplate = computed(() => {
  const sel = selected.value;
  const item = sel?.kind === 'item' ? assets.value.equipment.items[sel.owner] : undefined;
  return item ? { id: item.template, label: assets.value.equipment.templates[item.template]?.label ?? item.template, region: (sel!.def as ResolvedLayer).region } : null;
});

function onKey(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || !selected.value) return;
  const d = selected.value.def;
  const step = e.shiftKey ? 10 : 1;
  const moves: Record<string, () => void> = {
    ArrowLeft: () => (d.offset = { ...d.offset, x: d.offset.x - step }),
    ArrowRight: () => (d.offset = { ...d.offset, x: d.offset.x + step }),
    ArrowUp: () => (d.offset = { ...d.offset, y: d.offset.y - step }),
    ArrowDown: () => (d.offset = { ...d.offset, y: d.offset.y + step }),
    '[': () => (d.rotation -= step),
    ']': () => (d.rotation += step),
    '+': () => (d.scale = Math.round((d.scale + 0.01 * step) * 100) / 100),
    '-': () => (d.scale = Math.max(0.05, Math.round((d.scale - 0.01 * step) * 100) / 100)),
    PageUp: () => ((d.z += 1), scene.value?.rig.sortLayers()),
    PageDown: () => ((d.z -= 1), scene.value?.rig.sortLayers()),
  };
  const fn = moves[e.key];
  if (!fn) return;
  e.preventDefault();
  fn();
  bump();
}

// ---- validation, JSON import/export
const textureNames = computed(() => {
  void version.value;
  const s = scene.value;
  if (!s) return new Set<string>();
  const names = new Set(s.textures.exists(CHICKEN_ATLAS) ? s.textures.get(CHICKEN_ATLAS).getFrameNames() : []);
  overridden.value.forEach((n) => names.add(n));
  return names;
});
const issues = computed(() => {
  void version.value;
  return scene.value ? validateChickenAssets(assets.value, textureNames.value) : [];
});
const allTextures = computed(() => {
  void version.value;
  return textureList(assets.value)
    .map((t) => t.name)
    .sort();
});

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}
function exportAll() {
  download('rig.json', assets.value.rig);
  download('animations.json', assets.value.animations);
  download('equipment.json', assets.value.equipment);
}

async function importJson(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])];
  const next = cloneAssets(assets.value);
  try {
    for (const f of files) {
      const data = JSON.parse(await f.text());
      if ('bones' in data) next.rig = RigSchema.parse(data);
      else if ('animations' in data) next.animations = AnimationSetSchema.parse(data);
      else if ('items' in data) next.equipment = EquipmentVisualsSchema.parse(data);
      else throw new Error(`${f.name}: weder rig.json, animations.json noch equipment.json`);
    }
    const problems = validateChickenAssets(next, textureNames.value);
    assets.value = next;
    scene.value?.setAssets(next);
    applyLook();
    message.value = problems.length ? `Importiert mit ${problems.length} Hinweisen (siehe unten).` : `${files.length} Datei(en) importiert.`;
  } catch (err) {
    message.value = `Import fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`;
  }
  (e.target as HTMLInputElement).value = '';
}
function resetAssets() {
  if (!confirm('Alle Änderungen verwerfen und die Projekt-Dateien neu laden?')) return;
  assets.value = cloneAssets(chickenAssets);
  scene.value?.setAssets(assets.value);
  applyLook();
  message.value = 'Auf Projektstand zurückgesetzt.';
}

// ---- PNG replacement (preview only)
async function replacePngs(files: FileList | null, onlyName?: string) {
  for (const f of [...(files ?? [])]) {
    const name = onlyName ?? f.name.replace(/\.png$/i, '');
    const img = new Image();
    img.src = URL.createObjectURL(f);
    await img.decode();
    const { width, height } = assets.value.rig.canvas;
    if (img.naturalWidth !== width || img.naturalHeight !== height) sizeWarnings.value = [...new Set([...sizeWarnings.value, `${name}: ${img.naturalWidth}×${img.naturalHeight} statt ${width}×${height}`])];
    scene.value?.replaceTexture(name, img);
    if (!overridden.value.includes(name)) overridden.value = [...overridden.value, name];
  }
  bump();
}
function clearOverrides() {
  scene.value?.clearOverrides();
  overridden.value = [];
  sizeWarnings.value = [];
  bump();
}
const isOverridden = (n: string) => scene.value?.textures.exists(OVERRIDE_PREFIX + n) ?? false;
</script>

<template>
  <main class="flex flex-col gap-4 p-4 xl:flex-row">
    <section class="shrink-0">
      <div ref="host" class="overflow-hidden rounded border border-stone-300" />
      <div class="mt-2 flex flex-wrap items-center gap-3 text-sm">
        <label>Zoom <input v-model.number="view.zoom" type="range" min="0.3" max="2.5" step="0.05" /> {{ view.zoom.toFixed(2) }}×</label>
        <label><input v-model="view.dragMode" type="radio" value="offset" /> Ziehen verschiebt</label>
        <label><input v-model="view.dragMode" type="radio" value="pivot" /> Ziehen setzt Drehpunkt</label>
      </div>
      <div class="mt-1 flex flex-wrap gap-3 text-sm">
        <label><input v-model="view.overlays.canvasFrame" type="checkbox" /> Leinwand</label>
        <label><input v-model="view.overlays.collider" type="checkbox" /> <span class="text-fuchsia-600">Kollisionsbox</span></label>
        <label><input v-model="view.overlays.pivots" type="checkbox" /> <span class="text-red-600">Drehpunkte</span></label>
        <label><input v-model="view.overlays.attachments" type="checkbox" /> <span class="text-green-700">Andockpunkte</span></label>
        <label><input v-model="view.overlays.bones" type="checkbox" /> <span class="text-violet-600">Knochen</span></label>
      </div>
      <p class="mt-1 max-w-[760px] text-xs text-stone-500">
        Ebene anklicken (Liste rechts), dann ziehen oder Tastatur: Pfeile verschieben (Shift = 10 px), [ ] drehen, + − skalieren, Bild↑/Bild↓ Zeichenreihenfolge.
        Änderungen gelten nur hier – über „JSON exportieren“ sichern und nach <code>assets/chicken/</code> übernehmen.
      </p>
    </section>

    <section class="grid min-w-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
      <div class="space-y-3">
        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Animation</h2>
          <div class="flex flex-wrap items-center gap-2">
            <select v-model="anim.name" class="rounded border px-1">
              <option v-for="(_, name) in assets.animations.animations" :key="name" :value="name">{{ name }}</option>
            </select>
            <button class="rounded border px-2" @click="anim.paused = !anim.paused">{{ anim.paused ? '▶ Abspielen' : '⏸ Pause' }}</button>
            <button class="rounded border px-2" @click="restart">⟲ Neustart</button>
          </div>
          <label class="mt-2 block">Geschwindigkeit {{ anim.timeScale.toFixed(2) }}× <input v-model.number="anim.timeScale" type="range" min="0.05" max="2" step="0.05" class="w-full" /></label>
          <label v-if="assets.animations.animations[anim.name]?.speedFromVelocity" class="block">Simuliertes Lauftempo {{ anim.velocity.toFixed(2) }} <input v-model.number="anim.velocity" type="range" min="0.5" max="2" step="0.05" class="w-full" /></label>
          <label class="block">
            Zeit {{ anim.time.toFixed(2) }} s / {{ assets.animations.animations[anim.name]?.duration }} s
            <input type="range" min="0" :max="assets.animations.animations[anim.name]?.duration ?? 1" step="0.01" :value="anim.time" class="w-full" @input="anim.paused = true; scrub(Number(($event.target as HTMLInputElement).value))" />
          </label>
        </div>

        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Ausrüstung</h2>
          <label v-for="slot in EQUIPMENT_SLOTS" :key="slot" class="mb-1 flex items-center gap-2">
            <span class="w-20">{{ SLOT_LABEL[slot] }}</span>
            <select v-model="look.slots[slot]" class="w-0 flex-1 rounded border px-1">
              <option value="">–</option>
              <option v-for="e in gameConfig.equipment.filter((x) => x.slot === slot)" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <label class="mb-1 flex items-center gap-2">
            <span class="w-20">Frisur</span>
            <select v-model="look.hair" class="w-0 flex-1 rounded border px-1">
              <option v-for="h in gameConfig.cosmetics.hairstyles" :key="h.id" :value="h.id">{{ h.label }}</option>
            </select>
          </label>
        </div>

        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Federfarbe (über Farbmasken)</h2>
          <div class="flex flex-wrap items-center gap-1">
            <button class="rounded border px-2 text-xs" :class="look.color === null ? 'border-stone-800' : ''" @click="look.color = null">Original</button>
            <button
              v-for="c in gameConfig.cosmetics.colors"
              :key="c.id"
              :title="c.label"
              class="h-7 w-7 rounded-full border-2"
              :class="look.color === c.id ? 'border-stone-800' : 'border-stone-200'"
              :style="{ background: c.hex }"
              @click="look.color = c.id"
            />
            <input v-model="look.customColor" type="color" class="h-7 w-9" @input="look.color = 'custom'" />
          </div>
        </div>

        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">JSON</h2>
          <div class="flex flex-wrap gap-2">
            <button class="rounded bg-stone-800 px-2 py-1 text-white" @click="exportAll">Alle 3 exportieren</button>
            <button class="rounded border px-2 py-1" @click="download('rig.json', assets.rig)">rig.json</button>
            <button class="rounded border px-2 py-1" @click="download('animations.json', assets.animations)">animations.json</button>
            <button class="rounded border px-2 py-1" @click="download('equipment.json', assets.equipment)">equipment.json</button>
          </div>
          <label class="mt-2 block">Importieren (eine oder mehrere): <input type="file" accept=".json,application/json" multiple @change="importJson" /></label>
          <button class="mt-1 text-xs text-stone-500 underline" @click="resetAssets">Auf Projektstand zurücksetzen</button>
          <p v-if="message" class="mt-1 text-xs">{{ message }}</p>
          <ul v-if="issues.length" class="mt-2 max-h-32 overflow-auto text-xs text-red-700">
            <li v-for="i in issues" :key="i">{{ i }}</li>
          </ul>
          <p v-else class="mt-2 text-xs text-green-700">Keine Fehler in den Asset-Dateien.</p>
        </div>
      </div>

      <div class="space-y-3">
        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">Ebenen (oben = vorne)</h2>
          <ul class="max-h-72 overflow-auto">
            <li
              v-for="l in layers"
              :key="l.key"
              class="flex cursor-pointer items-center gap-2 rounded px-1"
              :class="l.key === selectedKey ? 'bg-amber-100' : 'hover:bg-stone-100'"
              @click="selectedKey = l.key"
            >
              <input type="checkbox" :checked="!l.hiddenByUser" :title="'Ebene ein-/ausblenden'" @click.stop="toggleLayer(l)" />
              <span class="w-8 text-right tabular-nums text-stone-500">{{ l.def.z }}</span>
              <span class="truncate">{{ l.kind === 'part' ? l.owner : `${l.kind}: ${l.owner}` }}</span>
              <span class="ml-auto truncate text-xs text-stone-400">{{ l.def.texture }}</span>
              <span v-if="!l.image.visible && !l.hiddenByUser" class="text-xs text-stone-400">verdeckt</span>
            </li>
          </ul>
        </div>

        <div v-if="selected" :key="`${selected.key}-${version}`" class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-2 font-semibold">{{ selected.key }}</h2>
          <p v-if="selectedTemplate" class="mb-2 text-xs text-stone-500">
            Vorlage „{{ selectedTemplate.label }}“: Werte hier gelten nur für dieses Item.
            <template v-if="selectedTemplate.region"> Die Grafik muss im <span class="text-sky-600">blauen Rahmen</span> bleiben.</template>
          </p>
          <div class="grid grid-cols-2 gap-2">
            <label>Versatz X <input type="number" step="1" :value="selected.def.offset.x" class="w-full rounded border px-1" @change="setNum(selected.def as never, 'offset.x', ($event.target as HTMLInputElement).value)" /></label>
            <label>Versatz Y <input type="number" step="1" :value="selected.def.offset.y" class="w-full rounded border px-1" @change="setNum(selected.def as never, 'offset.y', ($event.target as HTMLInputElement).value)" /></label>
            <label>Drehung ° <input type="number" step="1" :value="selected.def.rotation" class="w-full rounded border px-1" @change="setNum(selected.def as never, 'rotation', ($event.target as HTMLInputElement).value)" /></label>
            <label>Skalierung <input type="number" step="0.01" :value="selected.def.scale" class="w-full rounded border px-1" @change="setNum(selected.def as never, 'scale', ($event.target as HTMLInputElement).value)" /></label>
            <label>Reihenfolge (z) <input type="number" step="1" :value="selected.def.z" class="w-full rounded border px-1" @change="setNum(selected.def as never, 'z', ($event.target as HTMLInputElement).value, 'sort')" /></label>
          </div>

          <template v-if="selectedPart">
            <h3 class="mt-3 font-semibold">Drehpunkt des Teils</h3>
            <p class="text-xs text-stone-500">{{ selectedPart.pivot ? 'eigener Drehpunkt' : `vom Knochen „${selectedPart.bone}“` }}</p>
            <div class="grid grid-cols-2 gap-2">
              <label>X <input type="number" :value="(selectedPart.pivot ?? selectedBone!.pivot).x" class="w-full rounded border px-1" @change="setNum(selectedPart as never, 'pivot.x', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
              <label>Y <input type="number" :value="(selectedPart.pivot ?? selectedBone!.pivot).y" class="w-full rounded border px-1" @change="setNum(selectedPart as never, 'pivot.y', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
            </div>
            <button v-if="selectedPart.pivot" class="text-xs underline" @click="resetPivot">Eigenen Drehpunkt entfernen</button>
          </template>

          <template v-if="selectedBone">
            <h3 class="mt-3 font-semibold">Knochen „{{ selectedBone.id }}“ (Drehpunkt für alle Kinder)</h3>
            <div class="grid grid-cols-2 gap-2">
              <label>X <input type="number" :value="selectedBone.pivot.x" class="w-full rounded border px-1" @change="setNum(selectedBone as never, 'pivot.x', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
              <label>Y <input type="number" :value="selectedBone.pivot.y" class="w-full rounded border px-1" @change="setNum(selectedBone as never, 'pivot.y', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
            </div>
          </template>

          <template v-if="selectedAttachment">
            <h3 class="mt-3 font-semibold">Andockpunkt</h3>
            <label class="block">Punkt
              <select :value="selectedAttachment.id" class="rounded border px-1" @change="setAttach(($event.target as HTMLSelectElement).value)">
                <option v-for="a in assets.rig.attachments" :key="a.id" :value="a.id">{{ a.id }} (Knochen {{ a.bone }})</option>
              </select>
            </label>
            <div class="grid grid-cols-3 gap-2">
              <label>X <input type="number" :value="selectedAttachment.pivot.x" class="w-full rounded border px-1" @change="setNum(selectedAttachment as never, 'pivot.x', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
              <label>Y <input type="number" :value="selectedAttachment.pivot.y" class="w-full rounded border px-1" @change="setNum(selectedAttachment as never, 'pivot.y', ($event.target as HTMLInputElement).value, 'rebuild')" /></label>
              <label>Drehung <input type="number" :value="selectedAttachment.rotation" class="w-full rounded border px-1" @change="setNum(selectedAttachment as never, 'rotation', ($event.target as HTMLInputElement).value)" /></label>
            </div>
            <p class="text-xs text-stone-500">Gilt für alle Items an diesem Andockpunkt.</p>
          </template>
        </div>

        <div class="rounded border bg-white p-3 text-sm">
          <h2 class="mb-1 font-semibold">PNG austauschen (nur Vorschau)</h2>
          <label class="block">Mehrere auf einmal (Dateiname = Texturname): <input type="file" accept="image/png" multiple @change="replacePngs(($event.target as HTMLInputElement).files)" /></label>
          <ul v-if="sizeWarnings.length" class="mt-1 text-xs text-red-700">
            <li v-for="w in sizeWarnings" :key="w">⚠ {{ w }}</li>
          </ul>
          <details class="mt-1">
            <summary class="cursor-pointer text-xs text-stone-600">Einzeln ({{ allTextures.length }} Texturen, {{ overridden.length }} ersetzt)</summary>
            <ul class="max-h-48 overflow-auto text-xs">
              <li v-for="t in allTextures" :key="t" class="flex items-center gap-2">
                <span :class="isOverridden(t) ? 'font-semibold text-green-700' : ''" class="w-48 truncate">{{ t }}</span>
                <input type="file" accept="image/png" class="text-xs" @change="replacePngs(($event.target as HTMLInputElement).files, t)" />
              </li>
            </ul>
          </details>
          <button v-if="overridden.length" class="mt-1 text-xs underline" @click="clearOverrides">Ersetzungen verwerfen</button>
        </div>
      </div>
    </section>
  </main>
</template>
