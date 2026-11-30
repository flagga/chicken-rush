import { ATTRIBUTE_IDS, attributeCap, type AttributeId, type EquipmentItem, type GameConfig } from '@chicken-rush/protocol';

/** Permanent build of a chicken: training levels per attribute and the equipped item ids. */
export interface Loadout {
  training: Partial<Record<AttributeId, number>>;
  equipped: string[];
}

export const EMPTY_LOADOUT: Loadout = { training: {}, equipped: [] };

export interface AttributeBonus {
  training: number;
  equipment: number;
  /** training + equipment before the cap. */
  raw: number;
  /** Bonus actually applied after the permanent cap. */
  effective: number;
}

export interface EffectiveStats {
  bonuses: Record<AttributeId, AttributeBonus>;
  speed: number;
  jumpHeight: number;
  /** Flap multiplier (1 … 1.35): reach and knockback ×, cooldown ÷. */
  wingPower: number;
  airJumps: number;
  absorbHits: number;
  iceGrip: boolean;
  glide: boolean;
}

export class LoadoutError extends Error {}

export function resolveEquipment(config: GameConfig, loadout: Loadout): EquipmentItem[] {
  const usedSlots = new Set<string>();
  return loadout.equipped.map((itemId) => {
    const item = config.equipment.find((e) => e.id === itemId);
    if (!item) throw new LoadoutError(`unknown equipment ${itemId}`);
    if (usedSlots.has(item.slot)) throw new LoadoutError(`slot ${item.slot} equipped twice`);
    usedSlots.add(item.slot);
    return item;
  });
}

/** multiplier = 1 + min(cap, training_bonus + equipped_bonus), cap per attribute (GAME_BALANCING.md §2). */
export function computeEffectiveStats(config: GameConfig, loadout: Loadout): EffectiveStats {
  const items = resolveEquipment(config, loadout);
  const maxLevel = config.training.levelPrices.length;

  const bonuses = {} as Record<AttributeId, AttributeBonus>;
  const value = {} as Record<AttributeId, number>;
  for (const attr of ATTRIBUTE_IDS) {
    const level = loadout.training[attr] ?? 0;
    if (!Number.isInteger(level) || level < 0 || level > maxLevel) {
      throw new LoadoutError(`invalid training level ${level} for ${attr}`);
    }
    const training = level * config.training.bonusPerLevel;
    const equipment = items.reduce((sum, item) => sum + (item.attributeBonuses[attr] ?? 0), 0);
    const raw = round(training + equipment);
    const effective = Math.min(attributeCap(config, attr), raw);
    bonuses[attr] = { training: round(training), equipment: round(equipment), raw, effective };
    const base = config.attributes.list.find((a) => a.id === attr)!.base;
    value[attr] = base * (1 + effective);
  }

  return {
    bonuses,
    speed: value.speed,
    jumpHeight: value.jump,
    wingPower: value.wings / config.attributes.list.find((a) => a.id === 'wings')!.base,
    airJumps: items.reduce((sum, item) => sum + item.airJumps, 0),
    absorbHits: items.reduce((sum, item) => sum + item.absorbHits, 0),
    iceGrip: items.some((item) => item.abilities.includes('iceGrip')),
    glide: items.some((item) => item.abilities.includes('glide')),
  };
}

// Avoids 0.15 + 0.1 = 0.25000000000000006 leaking into UI and cap comparisons.
function round(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
