import { MediaRejection } from './media-errors.ts';
import type { MediaKind, TileLevel } from './media.ts';

/** The photo widths apps choose from (PLAN §8); a smaller photo is never enlarged. */
export const PHOTO_WIDTHS = [480, 960, 1600, 2400] as const;

/** The largest image of each kind the worker opens, in pixels, so a crafted file cannot exhaust memory. */
export const MAX_PIXELS: Readonly<Record<MediaKind, number>> = {
  photo: 120_000_000,
  panorama: 16_384 * 8192,
  document: 60_000_000,
};

export const TILE_SIZE = 512;
/** The small panorama shown at once, then the one used before the tiles arrive. */
export const PANORAMA_BASE_WIDTH = 2048;
export const PANORAMA_LOW_WIDTH = 4096;
const TILE_LEVEL_WIDTHS = [4096, 8192, 16_384] as const;
// Phone panoramas are rarely exactly 2:1; a pixel or two off is resized away.
const RATIO_TOLERANCE_PX = 2;

/** Refuses an image too large to open safely. */
export const ensurePixelsAllowed = (kind: MediaKind, width: number, height: number) => {
  if (width < 1 || height < 1) throw new MediaRejection('image_unreadable');
  if (width * height > MAX_PIXELS[kind]) throw new MediaRejection('image_too_large');
};

/** The widths of a photo's variants, smallest first: at most the photo's own width. */
export const photoWidths = (sourceWidth: number): number[] => {
  const smaller: number[] = PHOTO_WIDTHS.filter((width) => width < sourceWidth);
  const largest = Math.min(sourceWidth, PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1] ?? sourceWidth);
  return smaller.includes(largest) ? smaller : [...smaller, largest];
};

/** WebP takes no side longer than this. */
const MAX_PHOTO_HEIGHT = 16_383;

/** Refuses a photo so tall that its largest variant could not be encoded. */
export const ensurePhotoHeight = (width: number, height: number) => {
  const largest = Math.max(...photoWidths(width));
  if ((height * largest) / width > MAX_PHOTO_HEIGHT) throw new MediaRejection('image_too_large');
};

export type PanoramaPlan = {
  readonly baseWidth: number;
  readonly lowWidth: number;
  /** Tile levels, smallest first, each `width × width / 2` cut into 512 px tiles. */
  readonly levels: readonly TileLevel[];
};

/**
 * A panorama must be equirectangular (twice as wide as high) and at least 4096 px wide. It gets a
 * base and a low image and a tile level for each of 4096, 8192 and 16384 it reaches.
 */
export const planPanorama = (width: number, height: number): PanoramaPlan => {
  if (Math.abs(width - 2 * height) > RATIO_TOLERANCE_PX) throw new MediaRejection('not_panorama');
  if (width < PANORAMA_LOW_WIDTH) throw new MediaRejection('panorama_too_small');
  return {
    baseWidth: PANORAMA_BASE_WIDTH,
    lowWidth: PANORAMA_LOW_WIDTH,
    levels: TILE_LEVEL_WIDTHS.filter((level) => level <= width).map((level) => ({
      width: level,
      cols: level / TILE_SIZE,
      rows: level / 2 / TILE_SIZE,
    })),
  };
};

/** The tile layout the tour viewer reads (`packages/tour-viewer` `tilePath`). */
export const tilePath = (level: number, col: number, row: number) => `${level}/${col}_${row}.jpg`;

/** Every public file of one media item lives under this folder, so removal clears it at once. */
export const publicPrefixOf = (mediaId: string) => `public/media/${mediaId}/`;

/**
 * Where the worker writes a photo's or room's files: a folder per content, so a new version gets
 * new URLs and the old ones can be cached for good (`immutable`).
 */
export const publicFolderOf = (mediaId: string, checksum: string) =>
  `${publicPrefixOf(mediaId)}${checksum.slice(0, 16)}`;

/** Every cleaned copy of one document lives under this folder of the private bucket. */
export const privatePrefixOf = (mediaId: string) => `private/media/${mediaId}/`;

/** The cleaned copy of a document, in the private bucket. */
export const documentKeyOf = (mediaId: string, checksum: string, extension: 'pdf' | 'jpg') =>
  `${privatePrefixOf(mediaId)}${checksum.slice(0, 16)}/document.${extension}`;
