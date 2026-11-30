/**
 * The places of the stall (docs/UX_PLAN.md §2): every player page is a place with a name and an icon. The header's
 * place bar, the stall scene and the "what's next" hint all use this list.
 */
export interface Place {
  id: PlaceId;
  path: string;
  name: string;
  icon: string;
}

export type PlaceId = 'stall' | 'book' | 'gossip' | 'ladder' | 'shop' | 'gym' | 'mirror' | 'yard' | 'start' | 'crown' | 'chronicle';

export const PLACES: Place[] = [
  { id: 'stall', path: '/', name: 'Stall', icon: '🏠' },
  { id: 'book', path: '/stallbuch', name: 'Stallbuch', icon: '📖' },
  { id: 'gossip', path: '/gackerecke', name: 'Gackerecke', icon: '💬' },
  { id: 'ladder', path: '/hackordnung', name: 'Hackordnung', icon: '🪜' },
  { id: 'shop', path: '/hofladen', name: 'Hofladen', icon: '🧺' },
  { id: 'gym', path: '/fitness-scheune', name: 'Fitness-Scheune', icon: '🏋️' },
  { id: 'mirror', path: '/spiegel', name: 'Spiegel', icon: '🪞' },
  { id: 'yard', path: '/uebungshof', name: 'Übungshof', icon: '🌾' },
  { id: 'start', path: '/startlinie', name: 'Startlinie', icon: '🏁' },
  { id: 'crown', path: '/kroenung', name: 'Krönung', icon: '👑' },
  { id: 'chronicle', path: '/stallchronik', name: 'Stallchronik', icon: '📜' },
];

export const place = (id: PlaceId): Place => PLACES.find((p) => p.id === id)!;
