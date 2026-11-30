/**
 * Naming and size rules for the track art (docs/LEVEL_ART_SPEC.md). Art is delivered at 2× the world resolution:
 * a 32 px world tile is a 64 px PNG. Shared by the art check/atlas build, the level builder and the renderer.
 */

export const LEVEL_WORLDS = ['buero', 'stall', 'aquarium', 'weltall', 'freistadt', 'comic'] as const;
export type LevelWorld = (typeof LEVEL_WORLDS)[number];
export const COMMON_ART = 'common';

/** World pixels per tile; every solid is a multiple of this. */
export const TILE = 32;
/** PNG pixels per world pixel. */
export const ART_SCALE = 2;
export const BACKGROUND_LAYERS = ['far', 'mid', 'near'] as const;
export type BackgroundLayer = (typeof BACKGROUND_LAYERS)[number];

/** Ground tile names (`<world>_ground_<name>`); the `_2` variants are optional. */
export const GROUND_TILES = ['top_left', 'top', 'top_right', 'left', 'fill', 'right', 'bottom_left', 'bottom', 'bottom_right'] as const;
export const GROUND_VARIANTS = ['top_2', 'fill_2'] as const;
export const ONEWAY_TILES = ['left', 'mid', 'right'] as const;

/** Object blocks per world, size in world px (PNG = 2×). */
export const OBJECT_BLOCKS: Record<string, { w: number; h: number }> = {
  buero_desk: { w: 256, h: 128 },
  buero_keyboard: { w: 320, h: 32 },
  buero_mug: { w: 64, h: 64 },
  stall_haybale: { w: 64, h: 64 },
  stall_crate: { w: 64, h: 64 },
  stall_feedsack: { w: 64, h: 96 },
  aquarium_chest: { w: 96, h: 64 },
  aquarium_shell: { w: 64, h: 64 },
  aquarium_rock: { w: 128, h: 96 },
  weltall_satellite: { w: 96, h: 64 },
  weltall_crate: { w: 64, h: 64 },
  weltall_moonrock: { w: 128, h: 64 },
  freistadt_barrel: { w: 64, h: 64 },
  freistadt_market_stall: { w: 192, h: 96 },
  freistadt_well: { w: 96, h: 96 },
  comic_watertank: { w: 96, h: 128 },
  comic_ac_unit: { w: 64, h: 64 },
  comic_billboard: { w: 192, h: 96 },
};

/** Fixed sizes (world px) of the per-world pieces besides tiles and objects. */
export const WORLD_PIECES = {
  moving: { w: 128, h: 32 },
  spikes: { w: 32, h: 16 },
  saw: { w: 48, h: 48 },
  wrecking_ball: { w: 64, h: 64 },
  chain: { w: 16, h: 32 },
} as const;

/** Shared pieces (assets/level/common), world px. */
export const COMMON_PIECES: Record<string, { w: number; h: number }> = {
  ice_top_left: { w: 32, h: 32 },
  ice_top: { w: 32, h: 32 },
  ice_top_right: { w: 32, h: 32 },
  conveyor_left: { w: 32, h: 32 },
  conveyor_right: { w: 32, h: 32 },
  conveyor_mid_1: { w: 32, h: 32 },
  conveyor_mid_2: { w: 32, h: 32 },
  conveyor_mid_3: { w: 32, h: 32 },
  conveyor_mid_4: { w: 32, h: 32 },
  water_top_1: { w: 32, h: 32 },
  water_top_2: { w: 32, h: 32 },
  water_top_3: { w: 32, h: 32 },
  water_top_4: { w: 32, h: 32 },
  water_fill: { w: 32, h: 32 },
  laser_emitter: { w: 32, h: 32 },
  laser_beam_1: { w: 32, h: 16 },
  laser_beam_2: { w: 32, h: 16 },
  laser_beam_3: { w: 32, h: 16 },
  checkpoint_idle: { w: 32, h: 96 },
  checkpoint_active: { w: 32, h: 96 },
  start_gate: { w: 160, h: 160 },
  finish_gate: { w: 160, h: 192 },
  finish_crowd: { w: 320, h: 96 },
  sign_board: { w: 64, h: 48 },
  golden_nest: { w: 256, h: 160 },
  golden_statue: { w: 96, h: 128 },
};

export const TRANSITION_SIZE = { width: 3840, height: 1080 } as const;
export const BACKGROUND_SIZE = { width: 1920, height: 1080 } as const;

export type ArtRule = { kind: 'fixed'; width: number; height: number } | { kind: 'deco' } | { kind: 'background' } | { kind: 'unknown' };

/**
 * Expected PNG size for an art file name in a world folder (or "common"). Deco has free sizes; unknown names are
 * reported so typos do not silently go unused.
 */
export function artRule(folder: string, name: string): ArtRule {
  const px = (s: { w: number; h: number }): ArtRule => ({ kind: 'fixed', width: s.w * ART_SCALE, height: s.h * ART_SCALE });
  if (folder === COMMON_ART) {
    if (COMMON_PIECES[name]) return px(COMMON_PIECES[name]);
    if (/^transition_[a-z]+_[a-z]+$/.test(name)) return { kind: 'fixed', ...TRANSITION_SIZE };
    return { kind: 'unknown' };
  }
  const prefix = `${folder}_`;
  if (!name.startsWith(prefix)) return { kind: 'unknown' };
  const rest = name.slice(prefix.length);
  const tiles: readonly string[] = [...GROUND_TILES, ...GROUND_VARIANTS];
  if (rest.startsWith('ground_') && tiles.includes(rest.slice(7))) return px({ w: TILE, h: TILE });
  if (rest.startsWith('oneway_') && [...ONEWAY_TILES, 'mid_2'].includes(rest.slice(7))) return px({ w: TILE, h: TILE });
  if (rest.startsWith('bg_') && (BACKGROUND_LAYERS as readonly string[]).includes(rest.slice(3))) return { kind: 'background' };
  if (rest.startsWith('deco_')) return { kind: 'deco' };
  if (rest in WORLD_PIECES) return px(WORLD_PIECES[rest as keyof typeof WORLD_PIECES]);
  if (OBJECT_BLOCKS[name]) return px(OBJECT_BLOCKS[name]);
  return { kind: 'unknown' };
}

/** Manifest written by the art build and read by the game: which atlases and backgrounds exist. */
export interface LevelArtManifest {
  version: 1;
  folders: Record<string, { frames: string[]; backgrounds: string[]; transitions: string[] }>;
}
