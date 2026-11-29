<script setup lang="ts">
import Phaser from 'phaser';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import type { Appearance } from '../game/appearance';
import { gameConfig } from '../game/data';
import { ChickenView } from '../game/render';
import { preloadChickenAtlas } from '../game/rig/ChickenRig';

/** Live preview of the chicken with its look and visible equipment (same renderer as the race). */
const props = defineProps<{ appearance: Appearance }>();
const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;
let view: ChickenView | undefined;

class PreviewScene extends Phaser.Scene {
  preload() {
    preloadChickenAtlas(this);
  }
  create() {
    this.cameras.main.setBackgroundColor('#e1f5fe');
    this.add.rectangle(110, 150, 220, 20, 0x7cb342).setOrigin(0.5, 0);
    // No name label: the preview is scaled up and the name is edited right next to it.
    view = new ChickenView(this, 0xffffff, 260, undefined, { config: gameConfig, appearance: props.appearance });
    view.container.setScale(2.2);
  }
  override update() {
    view?.update({ feetX: 110, feetY: 150, vx: 0, vy: 0, facing: 1, grounded: true, sprinting: false, gliding: false, dead: false }, 1 / 60);
    view?.container.setScale(2.2);
  }
}

onMounted(() => {
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: 220, height: 180, scene: PreviewScene, banner: false });
});
watch(
  () => props.appearance,
  (a) => view?.setLook({ config: gameConfig, appearance: a }),
  { deep: true },
);
onUnmounted(() => game?.destroy(true));
</script>

<template>
  <div ref="host" class="overflow-hidden rounded border border-amber-200" />
</template>
