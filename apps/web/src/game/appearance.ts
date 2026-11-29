import type { GameConfig } from '@chicken-rush/protocol';

/** A player's look as stored by the game: colour id, hairstyle, cosmetic accessories, equipped items. */
export interface Appearance {
  color: string;
  hair: string;
  accessories: string[];
  equipment: string[];
}

export const DEFAULT_APPEARANCE: Appearance = { color: 'white', hair: 'comb', accessories: [], equipment: [] };

export function colorHex(config: GameConfig, colorId: string): number {
  const hex = config.cosmetics.colors.find((c) => c.id === colorId)?.hex ?? '#fafafa';
  return parseInt(hex.slice(1), 16);
}
