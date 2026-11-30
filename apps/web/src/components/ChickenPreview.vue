<script setup lang="ts">
import Phaser from 'phaser';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import type { Appearance } from '../game/appearance';
import { gameConfig } from '../game/data';
import { ChickenView } from '../game/render';
import { preloadChickenAtlas } from '../game/rig/ChickenRig';
import { hasArt } from '../story/art';

/** Live preview of the chicken with its look and visible equipment (same renderer as the race). */
const props = defineProps<{ appearance: Appearance }>();
const host = ref<HTMLDivElement>();
let game: Phaser.Game | undefined;
let view: ChickenView | undefined;

class PreviewScene extends Phaser.Scene {
  preload() {
    preloadChickenAtlas(this);
    // The painted stall interior (hub art) when delivered, else a piece of the stall level's background.
    if (hasArt('hub/hub_bg')) {
      if (!this.textures.exists('preview:barn')) this.load.image('preview:barn', '/art/hub/hub_bg.png');
    } else for (const layer of ['far', 'mid']) if (!this.textures.exists(`preview:${layer}`)) this.load.image(`preview:${layer}`, `/art/level/stall_bg_${layer}.png`);
  }
  create() {
    // Rendered at 2× (camera zoom) so the chicken stays sharp; a piece of the stall behind it, a soft shadow below.
    this.cameras.main.setZoom(2).centerOn(110, 90).setBackgroundColor('#fde7c0');
    if (this.textures.exists('preview:barn')) {
      // The wall-floor line of the barn art sits at 84 % of its height: there the chicken stands.
      const barn = this.add.image(110, 150 + (1 - 0.84) * 180, 'preview:barn').setOrigin(0.5, 1);
      barn.setScale(180 / barn.height);
    }
    for (const layer of ['far', 'mid']) {
      if (!this.textures.exists(`preview:${layer}`)) continue;
      const img = this.add.image(110, 180, `preview:${layer}`).setOrigin(0.5, 1);
      img.setScale(Math.max(220 / img.width, 180 / img.height) * (layer === 'mid' ? 1.6 : 1.2));
    }
    this.add.ellipse(110, 152, 70, 12, 0x3b2352, 0.25);
    // No name label: the preview is scaled up and the name is edited right next to it.
    view = new ChickenView(this, 0xffffff, 260, undefined, { config: gameConfig, appearance: props.appearance });
    view.container.setScale(2.2);
  }
  override update() {
    view?.update({ feetX: 110, feetY: 150, vx: 0, vy: 0, facing: 1, grounded: true, gliding: false, dead: false }, 1 / 60);
    view?.container.setScale(2.2);
  }
}

onMounted(() => {
  game = new Phaser.Game({ type: Phaser.AUTO, parent: host.value, width: 440, height: 360, scene: PreviewScene, banner: false, scale: { mode: Phaser.Scale.FIT } });
});
watch(
  () => props.appearance,
  (a) => view?.setLook({ config: gameConfig, appearance: a }),
  { deep: true },
);
onUnmounted(() => game?.destroy(true));
</script>

<template>
  <div ref="host" class="card aspect-[11/9] w-full overflow-hidden" />
</template>
