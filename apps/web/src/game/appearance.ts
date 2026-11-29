import type { GameConfig } from '@chicken-rush/protocol';

/** A player's look as stored by the game: colour id, hairstyle, equipped items. */
export interface Appearance {
  color: string;
  hair: string;
  equipment: string[];
}

export const DEFAULT_APPEARANCE: Appearance = { color: 'white', hair: 'comb', equipment: [] };

export function colorHex(config: GameConfig, colorId: string): number {
  const hex = config.cosmetics.colors.find((c) => c.id === colorId)?.hex ?? '#fafafa';
  return parseInt(hex.slice(1), 16);
}
