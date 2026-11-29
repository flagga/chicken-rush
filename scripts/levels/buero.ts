/**
 * Büro prologue (GAME_DESIGN §8): the oversized Cyberhouse office. A wide, easy start for the whole field, then desk
 * climbing, thumbtacks, a helpful conveyor to learn the mechanic, the desk fan, a moving tray over the cable duct and
 * a conveyor running against you. Ends on a desk from which the chickens jump down into the stall.
 * 122 tiles ≈ 3 900 px, followed by a 3-tile gap so the office and stall floors do not touch.
 */
import type { LevelBuilder } from './builder.ts';

const F = 32;
export const BUERO_TILES = 125;

export function buildBuero(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('buero', x(0), BUERO_TILES, F);

  // A — start: room for the whole field, start arch and the office sign.
  b.floor(x(0), 26, F)
    .deco('buero_deco_office_sign', x(2), F)
    .deco('start_gate', x(7), F)
    .deco('buero_deco_plant', x(16), F)
    .deco('buero_deco_cables', x(20), F);

  // B — up a coffee mug onto the desk, past the monitor, down onto the thumbtacks' far side.
  b.object('buero_mug', x(24), F)
    .object('buero_desk', x(27), F)
    .deco('buero_deco_monitor', x(29), F - 4)
    .deco('buero_deco_pencil_cup', x(33), F - 4)
    .floor(x(26), 24, F)
    .spikes(x(37), F, 3);

  // C — a conveyor that helps (to learn the mechanic), shelf boards above it, the keyboard as a low step.
  b.ground(x(50), F, 18, 4, { kind: 'conveyor', speed: 100 })
    .plank(x(54), F - 3, 4)
    .plank(x(60), F - 5, 4)
    .deco('buero_deco_sticky_notes', x(61), F - 5)
    .floor(x(68), 16, F)
    .object('buero_keyboard', x(70), F)
    .checkpoint(x(73), F - 14, F, F);

  // D — the desk fan sweeps the floor, a tray carries the chickens across the cable duct.
  b.saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.2 })
    .moving(x(85), F - 1, { path: [{ x: 0, y: 0 }, { x: 3, y: 0 }], period: 2.6 })
    .deco('buero_deco_cables', x(86), F + 1, { layer: 'front' })
    .floor(x(92), 8, F)
    .deco('buero_deco_plant', x(95), F);

  // E — conveyor against the running direction with mugs on it, then up onto the last desk and down into the stall.
  b.ground(x(100), F, 14, 4, { kind: 'conveyor', speed: -80 })
    .object('buero_mug', x(105), F)
    .object('buero_mug', x(110), F)
    .floor(x(114), 8, F)
    .object('buero_desk', x(114), F)
    .deco('buero_deco_monitor', x(116), F - 4)
    .deco('buero_deco_sticky_notes', x(120), F - 4);

  b.path([
    [x(4), F],
    [x(24), F],
    [x(27), F - 4],
    [x(35), F - 4],
    [x(37), F],
    [x(85), F],
    [x(92), F],
    [x(112), F],
    [x(114), F - 4],
    [x(122), F - 4],
    [x(BUERO_TILES), F],
  ]);
  return x(BUERO_TILES);
}
