import type { SceneTiles, TileLevel } from '@uplink/contracts';

/**
 * Phones short of memory stop at this width. A full 8192 level is up to 128 MB of textures,
 * 4096 is a quarter of that.
 */
export const LOW_MEMORY_MAX_WIDTH = 4096;

/** The one layout of tile files, shared with the media worker: `<tilesUrl>/<level>/<col>_<row>.jpg`. */
export const tilePath = (level: number, col: number, row: number) => `${level}/${col}_${row}.jpg`;

export const tileUrl = (tiles: SceneTiles, level: number, col: number, row: number) => {
  const folder = tiles.tilesUrl.endsWith('/') ? tiles.tilesUrl : `${tiles.tilesUrl}/`;
  return new URL(tilePath(level, col, row), folder).href;
};

/**
 * The levels the viewer may use. Levels go from small to large, so a capped list keeps the same
 * indexes, and the smallest level always stays.
 */
export const usableLevels = (levels: readonly TileLevel[], lowMemory: boolean): TileLevel[] => {
  if (!lowMemory) return [...levels];
  const [smallest, ...larger] = levels;
  if (!smallest) return [];
  return [smallest, ...larger.filter(({ width }) => width <= LOW_MEMORY_MAX_WIDTH)];
};
