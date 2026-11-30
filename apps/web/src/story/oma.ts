import type { Appearance } from '../game/appearance';

/**
 * Oma Gertrude (docs/STORY.md): what she says where. Each line shows once per player (key `oma:<id>`), never carries
 * anything needed to play. `{name}` is the player's name.
 */
export type OmaPose = 'talk' | 'happy' | 'surprised' | 'wink';

export const OMA_LINES: Record<string, { pose: OmaPose; text: string }> = {
  hatch: { pose: 'happy', text: 'Na, wer bist denn du? Willkommen im Stall, {name}! Such dir ein schönes Federkleid aus.' },
  stall: { pose: 'wink', text: 'Das sind deine Stallgenossen. Und deine Gegner. Hihi.' },
  book: { pose: 'talk', text: 'Ins Stallbuch trägt sich jedes Huhn ein. Keine Sorge, das bleibt unter uns … bis zur Gackerrunde.' },
  sealed: { pose: 'happy', text: 'Versiegelt! Jetzt bist du ein richtiges Stallhuhn.' },
  gossip: { pose: 'wink', text: 'Wer das Goldene Huhn werden will, muss seine Gegner kennen. Was glaubst du, haben die anderen ins Stallbuch geschrieben?' },
  ladder: { pose: 'talk', text: 'Ganz oben sitzt, wer den Stall am besten kennt. Die Aussicht da oben ist herrlich.' },
  shop: { pose: 'happy', text: 'Körner sind zum Ausgeben da, Schätzchen. Und zurückgeben darfst du alles, bis der große Lauf beginnt.' },
  gym: { pose: 'talk', text: 'Schneller laufen, höher springen, kräftiger flattern. Ohne Fleiß kein Goldenes Nest!' },
  mirror: { pose: 'happy', text: 'Hübsch, hübsch! Federkleid und Frisur kosten hier nichts.' },
  yard: { pose: 'talk', text: 'Hier kannst du alles gefahrlos ausprobieren. Die Strohpuppen halten was aus.' },
  start: { pose: 'surprised', text: 'Bereit? Dann gibt’s kein Zurück mehr: kein Hofladen, kein Training. Außer du überlegst es dir nochmal.' },
  crown: { pose: 'happy', text: 'Ich war damals schneller. Aber gut gemacht, ihr alle!' },
  noCorn: { pose: 'talk', text: 'Noch keine Körner? Die gibt’s in der Gackerecke, für jeden richtigen Tipp.' },
};

/** Placeholder until her portraits are drawn: an old white hen with curls and glasses, drawn by the game. */
export const OMA_LOOK: Appearance = { color: 'white', hair: 'curls', equipment: ['lucky_glasses'] };
