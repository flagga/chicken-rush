import { sfx, type Sfx } from './audio';
import { computeEffectiveStats, type EffectiveStats, type Loadout } from '@chicken-rush/game-core';
import type { AttributeId, EquipmentSlot } from '@chicken-rush/protocol';
import { reactive } from 'vue';
import { api } from './api';
import { gameConfig } from './game/data';
import type { Appearance } from './game/appearance';
import { session } from './session';

export interface LoadoutState {
  coins: number;
  locked: string | null;
  inventory: Array<{ itemId: string; quantity: number; unitPricePaid: number }>;
  equipment: Partial<Record<EquipmentSlot, string>>;
  training: Record<AttributeId, number>;
  profile: { chickenName: string; color: string; hair: string };
}

/** The player's private build. Balances always come from the server response, never from local arithmetic. */
export const loadout = reactive({ state: null as LoadoutState | null, busy: false, error: '' });

function apply(s: LoadoutState) {
  loadout.state = s;
  if (session.me) session.me.coins = s.coins;
}

export async function refreshLoadout(): Promise<void> {
  apply(await api<LoadoutState>('/loadout'));
}

/** Calls a loadout endpoint; on success plays `sound` (buy, refund, equip). */
async function act(path: string, method: 'POST' | 'PUT', body: Record<string, unknown>, withKey = true, sound?: Sfx): Promise<boolean> {
  loadout.busy = true;
  loadout.error = '';
  try {
    apply(await api<LoadoutState>(path, { method, body: withKey ? { ...body, key: crypto.randomUUID() } : body }));
    if (sound) sfx(sound, { volume: 0.7 });
    return true;
  } catch (e) {
    loadout.error = e instanceof Error ? e.message : String(e);
    return false;
  } finally {
    loadout.busy = false;
  }
}

export const buy = (itemId: string, quantity = 1) => act('/shop/buy', 'POST', { itemId, quantity }, true, 'buy');
export const sell = (itemId: string, quantity = 1, unequip = false) => act('/shop/sell', 'POST', { itemId, quantity, unequip }, true, 'refund');
export const equip = (slot: EquipmentSlot, itemId: string | null) => act(`/equipment/${slot}`, 'PUT', { itemId }, false, 'equip');
export const upgrade = (attr: AttributeId) => act(`/training/${attr}/upgrade`, 'POST', {}, true, 'buy');
export const refundLevel = (attr: AttributeId) => act(`/training/${attr}/refund`, 'POST', {}, true, 'refund');
export const saveProfile = (p: LoadoutState['profile']) => act('/chicken', 'PUT', p, false, 'bok_happy');

export function owned(itemId: string): number {
  return loadout.state?.inventory.find((i) => i.itemId === itemId)?.quantity ?? 0;
}

export function asLoadout(s: LoadoutState, override: Partial<Loadout> = {}): Loadout {
  return { training: { ...s.training }, equipped: Object.values(s.equipment).filter((x): x is string => !!x), ...override };
}

export function statsOf(s: LoadoutState, override: Partial<Loadout> = {}): EffectiveStats {
  return computeEffectiveStats(gameConfig, asLoadout(s, override));
}

export function appearanceOf(s: LoadoutState): Appearance {
  return { color: s.profile.color, hair: s.profile.hair, equipment: asLoadout(s).equipped };
}
