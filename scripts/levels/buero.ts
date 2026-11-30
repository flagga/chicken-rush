/**
 * Büro prologue (GAME_DESIGN §8): the oversized Cyberhouse office. A wide, easy start for the whole field, then desk
 * climbing, thumbtacks, a helpful conveyor to learn the mechanic, the desk fan, a moving tray over the cable duct and
 * a conveyor running against you. Ends on a desk from which the chickens jump down into the stall.
 * 122 tiles ≈ 3 900 px, followed by a 3-tile gap so the office and stall floors do not touch.
 */
import type { LevelBuilder } from './builder.ts';
import { plantsAround, shelf, workstation } from './scenery.ts';

const F = 32;
export const BUERO_TILES = 125;

export function buildBuero(b: LevelBuilder, x0 = 0): number {
  const x = (t: number) => x0 + t;
  b.region('buero', x(0), BUERO_TILES, F);

  // A — start: the start gate between two potted plants.
  b.floor(x(0), 26, F).deco('start_gate', x(7), F);
  plantsAround(b, x(7), F, 160);

  // B — up a coffee mug onto the first workstation (office sign on the desk leg), down past spilled thumbtacks.
  b.object('buero_mug', x(24), F).floor(x(26), 24, F).spikes(x(39), F, 2);
  workstation(b, x(27), F).deco('buero_deco_office_sign', x(27), F, { flipX: true, dx: -40, dy: -70 });

  // C — a conveyor that helps (to learn the mechanic) under two shelf boards, then the keyboard with a pencil cup
  // beside it at the checkpoint.
  b.ground(x(50), F, 18, 4, { kind: 'conveyor', speed: 100 });
  shelf(b, x(54), F - 3, 4);
  shelf(b, x(60), F - 5, 4);
  b.floor(x(68), 16, F).checkpoint(x(67), F - 14, F, F).object('buero_keyboard', x(70), F).deco('buero_deco_pencil_cup', x(68), F, { dx: 10 });

  // Shortcut: a trampoline on the keyboard throws you up onto the shelf boards, high over the fan and the tray (no
  // waiting for it); a thumbtack lies on the second board. Hop over the trampoline to stay on the keyboard.
  b.trampoline(x(75), F - 1, 9)
    .plank(x(80), F - 9, 8)
    .plank(x(90), F - 9, 5)
    .spikes(x(92), F - 9, 1);

  // D — the desk fan sweeps the floor, a tray carries the chickens across the cable duct; a plant marks the far side.
  b.saw(x(80), F - 1, { path: [{ x: 0, y: 0 }, { x: 0, y: -3 }], period: 2.2 })
    .moving(x(85), F - 1, { path: [{ x: 0, y: 0 }, { x: 3, y: 0 }], period: 2.6 })
    .floor(x(92), 8, F)
    .deco('buero_deco_plant', x(96), F);

  // E — conveyor against the running direction with mugs on it, then up onto the last workstation and down into the stall.
  b.ground(x(100), F, 14, 4, { kind: 'conveyor', speed: -80 })
    .object('buero_mug', x(105), F)
    .object('buero_mug', x(110), F)
    .floor(x(114), 8, F);
  workstation(b, x(114), F);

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
