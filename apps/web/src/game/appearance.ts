import Phaser from 'phaser';
import type { GameConfig, VisualZone } from '@chicken-rush/protocol';

/**
 * Placeholder layers for hair, cosmetics and visible equipment (final cartoon sprites in M7).
 * Coordinates are relative to the feet (0,0) of a 40×44 chicken facing right; the container mirrors for left.
 * Functional equipment wins over a cosmetic accessory that uses the same body zone (GAME_DESIGN §5).
 */
export interface Appearance {
  color: string;
  hair: string;
  accessories: string[];
  equipment: string[];
}

export const DEFAULT_APPEARANCE: Appearance = { color: 'white', hair: 'comb', accessories: [], equipment: [] };

type Parts = { behind: Phaser.GameObjects.GameObject[]; front: Phaser.GameObjects.GameObject[] };

const RED = 0xe53935;

export function colorHex(config: GameConfig, colorId: string): number {
  const hex = config.cosmetics.colors.find((c) => c.id === colorId)?.hex ?? '#fafafa';
  return parseInt(hex.slice(1), 16);
}

export function buildAppearance(scene: Phaser.Scene, config: GameConfig, a: Appearance): Parts {
  const add = scene.add;
  const parts: Parts = { behind: [], front: [] };
  const equipped = a.equipment.map((id) => config.equipment.find((e) => e.id === id)).filter((e) => e !== undefined);
  const covered = new Set<VisualZone>(equipped.flatMap((e) => e.zones));
  const has = (id: string) => a.equipment.includes(id);

  // --- back layer
  if (has('double_wings')) parts.behind.push(add.triangle(-6, -24, 0, 0, 10, 0, -14, 30, RED).setStrokeStyle(2, 0x8e0000));
  if (has('aero_wings')) parts.behind.push(add.ellipse(-12, -24, 30, 14, 0xb3e5fc).setStrokeStyle(2, 0x0277bd).setAngle(-20));

  // --- hair (a helmet covers it)
  if (!has('eggshell_helmet')) {
    if (a.hair === 'comb') parts.front.push(add.triangle(2, -42, 0, 8, 6, 0, 12, 8, RED));
    if (a.hair === 'mohawk') [-4, 2, 8].forEach((x, i) => parts.front.push(add.triangle(x, -46 - (i === 1 ? 4 : 0), 0, 12, 4, 0, 8, 12, 0x8e24aa)));
    if (a.hair === 'curls') [-6, 0, 6].forEach((x) => parts.front.push(add.circle(x + 3, -44, 4, 0x6d4c41)));
    if (a.hair === 'swoop') parts.front.push(add.ellipse(4, -43, 22, 8, 0xffb300).setAngle(-15));
  }

  // --- cosmetics, unless functional equipment uses their zone
  for (const id of a.accessories) {
    const zone = config.cosmetics.accessories.find((c) => c.id === id)?.zone;
    if (!zone || covered.has(zone)) continue;
    if (id === 'bow_tie') parts.front.push(add.triangle(14, -16, 0, 0, 0, 8, 6, 4, 0xd81b60), add.triangle(20, -16, 6, 0, 6, 8, 0, 4, 0xd81b60));
    if (id === 'scarf') parts.front.push(add.rectangle(4, -17, 30, 6, 0x43a047));
    if (id === 'monocle') parts.front.push(add.circle(8, -30, 6).setStrokeStyle(2, 0xffc107));
    if (id === 'sunglasses') parts.front.push(add.rectangle(10, -30, 16, 6, 0x212121));
    if (id === 'flower') parts.front.push(add.circle(-8, -40, 5, 0xf06292), add.circle(-8, -40, 2, 0xffeb3b));
    if (id === 'party_hat') parts.front.push(add.triangle(2, -54, 0, 14, 6, 0, 12, 14, 0x29b6f6).setStrokeStyle(1, 0x01579b));
  }

  // --- functional equipment (always visible: you can see what someone bought)
  if (has('turbo_shoes')) [-6, 6].forEach((x) => parts.front.push(add.rectangle(x + 2, -1, 10, 5, RED)));
  if (has('mountain_boots')) [-6, 6].forEach((x) => parts.front.push(add.rectangle(x + 1, -3, 8, 8, 0x6d4c41)));
  if (has('flip_flops')) [-6, 6].forEach((x) => parts.front.push(add.rectangle(x + 2, 1, 11, 2, 0xffeb3b)));
  if (has('ice_claws')) [-6, 6].forEach((x) => parts.front.push(add.triangle(x + 4, 1, 0, 0, 3, 4, 6, 0, 0x90a4ae)));
  if (has('sports_jersey')) parts.front.push(add.rectangle(0, -14, 34, 10, 0x1e88e5).setStrokeStyle(1, 0x0d47a1), add.text(-4, -20, '7', { fontSize: '9px', color: '#ffffff', fontStyle: 'bold' }));
  if (has('eggshell_helmet')) parts.front.push(add.arc(2, -38, 14, 180, 360, false, 0xfffde7).setStrokeStyle(2, 0xbcaaa4));
  if (has('headphones')) parts.front.push(add.arc(2, -36, 14, 200, 340).setStrokeStyle(3, 0x424242), add.circle(-10, -32, 4, 0x424242));
  if (has('racing_glasses')) parts.front.push(add.rectangle(2, -30, 34, 3, 0x212121), add.rectangle(10, -30, 12, 7, 0x4fc3f7).setStrokeStyle(1, 0x212121));
  if (has('sweatband')) parts.front.push(add.rectangle(2, -38, 30, 4, 0xffffff).setStrokeStyle(1, 0xe53935));
  if (has('lucky_feather')) parts.front.push(add.ellipse(-8, -48, 6, 18, 0x66bb6a).setAngle(-25).setStrokeStyle(1, 0x2e7d32));

  return parts;
}
