/** Sound files the game uses (assets/audio/sfx|music/<name>.m4a); checked by scripts/assets/copy-audio.ts. */
export const SFX = [
  'cluck_1', 'cluck_2', 'cluck_3', 'cluck_4', 'squawk_1', 'squawk_2', 'bok_happy', 'cluck_tired', 'round_start',
  'jump', 'airjump_rocket', 'airjump_feather', 'land', 'land_hard', 'sprint_whoosh', 'flap',
  'hit', 'egg_throw', 'egg_splat', 'explosion', 'freeze', 'slip', 'bubble_on', 'bubble_pop', 'shield_block', 'parachute', 'nitro', 'rope_boing', 'wind',
  'respawn', 'checkpoint', 'countdown_tick', 'countdown_go', 'finish_fanfare', 'crowd_cheer', 'place_up', 'place_down',
  'ui_click', 'buy', 'refund', 'equip', 'coins', 'quiz_correct', 'quiz_wrong',
] as const;
export type Sfx = (typeof SFX)[number];
export const MUSIC = ['menu', 'buero', 'stall', 'aquarium', 'weltall', 'freistadt', 'comic', 'finale'] as const;
export type Music = (typeof MUSIC)[number];
