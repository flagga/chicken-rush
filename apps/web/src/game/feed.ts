import type { RaceEvent } from '@chicken-rush/game-core';

/**
 * Commentary line for a race event, grammatically right from the viewer's side ("trifft dich", "Dein Ei …").
 * `name` gives the display name of other players; `me` is the viewer's player id (or null for spectators).
 */
export function feedText(e: RaceEvent, me: string | null, name: (id: string) => string): string {
  const you = (id: string) => id === me;
  if (e.type === 'hit') {
    const by = name(e.by);
    const target = name(e.target);
    if (e.source === 'freeze') return you(e.by) ? `🧊 Dein Frost-Ei erwischt ${target}!` : you(e.target) ? `🧊 ${by} friert dich ein!` : `🧊 ${by} friert ${target} ein!`;
    if (e.source === 'egg') return you(e.by) ? `🥚 Dein Ei trifft ${target}!` : you(e.target) ? `🥚 ${by} trifft dich mit einem Ei!` : `🥚 ${by} trifft ${target} mit einem Ei!`;
    return you(e.by) ? `🐔 Du haust ${target} um!` : you(e.target) ? `🐔 ${by} haut dich um!` : `🐔 ${by} haut ${target} um!`;
  }
  if (e.type === 'blocked') {
    if (e.with === 'protection') return '';
    const what = e.with === 'shield' ? 'Schild' : 'Helm';
    return you(e.target) ? `🛡 Dein ${what} hält!` : `🛡 ${name(e.target)}s ${what} hält`;
  }
  if (e.type === 'death') return you(e.id) ? '🍳 Du bist Rührei!' : `🍳 ${name(e.id)} wurde zu Rührei!`;
  if (e.type === 'finish') return you(e.id) ? `🏁 Du bist im Ziel (${(e.ms / 1000).toFixed(2)} s)` : `🏁 ${name(e.id)} ist im Ziel (${(e.ms / 1000).toFixed(2)} s)`;
  if (e.type === 'item' && e.item === 'nitro') return you(e.id) ? '🚀 Du zündest Nitro!' : `🚀 ${name(e.id)} zündet Nitro!`;
  return '';
}
