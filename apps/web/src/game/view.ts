import Phaser from 'phaser';

/** Design size of the view in world px: the camera shows this much of the world, HUD layouts use these coordinates. */
export const VIEW = { width: 960, height: 540 } as const;
/**
 * The canvas renders at twice the design size (camera zoom 2): the level and effect art is delivered at 2×, and the
 * canvas is stretched to the page width, so a 960×540 back buffer looked blurry on large and retina screens.
 */
export const RENDER_SCALE = 2;
/** Rounded display font of the game (self-hosted, see main.ts). */
export const FONT = 'Fredoka, "Trebuchet MS", sans-serif';

/** Phaser config shared by the game pages; the host element sets the size (aspect-video). */
export function phaserConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: VIEW.width * RENDER_SCALE,
    height: VIEW.height * RENDER_SCALE,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    disableContextMenu: true,
  };
}

/** Main camera: zoomed to the design size and kept inside the level. */
export function setupCamera(scene: Phaser.Scene, bounds: { width: number; height: number }): Phaser.Cameras.Scene2D.Camera {
  return scene.cameras.main.setZoom(RENDER_SCALE).setBounds(0, 0, bounds.width, bounds.height);
}

/**
 * Screen-fixed layer whose children are placed in design coordinates (0…960 × 0…540). The camera zooms around its
 * centre, so the layer sits at the offset that maps design coordinates onto the zoomed screen.
 */
export function screenLayer(scene: Phaser.Scene, depth: number): Phaser.GameObjects.Container {
  const w = VIEW.width * RENDER_SCALE;
  const h = VIEW.height * RENDER_SCALE;
  return scene.add.container((w / 2) * (1 - 1 / RENDER_SCALE), (h / 2) * (1 - 1 / RENDER_SCALE)).setScrollFactor(0).setDepth(depth);
}

/** Visible world rectangle of the main camera (design size around the camera centre). */
export function viewRect(cam: Phaser.Cameras.Scene2D.Camera) {
  const cx = cam.scrollX + cam.width / 2;
  const cy = cam.scrollY + cam.height / 2;
  return { cx, cy, left: cx - VIEW.width / 2, top: cy - VIEW.height / 2, right: cx + VIEW.width / 2, bottom: cy + VIEW.height / 2 };
}

/**
 * Camera shake with intensities meant for the design view: Phaser scales the shake by the canvas width and the zoom,
 * so at 2× rendering the raw value would shake four times as hard.
 */
export function shake(scene: Phaser.Scene, ms: number, intensity: number): void {
  scene.cameras.main.shake(ms, intensity / (RENDER_SCALE * RENDER_SCALE));
}

/** Text style with the game font, rendered at the canvas resolution so it stays sharp under the camera zoom. */
export function textStyle(size: number, extra: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: FONT, fontSize: `${size}px`, color: '#ffffff', resolution: RENDER_SCALE, ...extra };
}

/** Outlined game text (white with a dark edge reads on every background). */
export function outlined(size: number, extra: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return textStyle(size, { stroke: '#3b2352', strokeThickness: Math.max(3, Math.round(size / 6)), fontStyle: '600', ...extra });
}

/**
 * Where the camera looks relative to the own chicken: ahead in the running direction, down while falling fast (so
 * landings and pits are not hidden behind the HUD), and a quick cut instead of a long pan back after a respawn.
 */
export class CameraLook {
  private ahead = 0;
  private down = 0;
  private wasDead = false;

  /** Offset from the feet to the point the camera should centre on. */
  update(p: { vx: number; vy: number; facing: number; grounded: boolean }, speed: number, dt: number): { x: number; y: number } {
    const ratio = Math.min(1.6, Math.abs(p.vx) / speed);
    this.ahead = Phaser.Math.Linear(this.ahead, p.facing * 140 * Math.min(1, ratio + 0.3), Math.min(1, dt * 2.5));
    this.down = Phaser.Math.Linear(this.down, !p.grounded && p.vy > 500 ? 90 : 0, Math.min(1, dt * 3));
    return { x: this.ahead, y: -40 + this.down };
  }

  /** Call every frame; on the frame the chicken comes back from the dead, cuts the camera to `at` with a short fade. */
  respawn(cam: Phaser.Cameras.Scene2D.Camera, dead: boolean, at: { x: number; y: number }): void {
    if (this.wasDead && !dead) {
      cam.centerOn(at.x, at.y);
      cam.fadeIn(180);
    }
    this.wasDead = dead;
  }
}
