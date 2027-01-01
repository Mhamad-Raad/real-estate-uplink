import { LOW_WIDTH, type PanoramaWidth } from '../panorama-width.ts';
import { type NadirPatch, coverNadir } from './nadir.ts';
import { type CubeFaces, stitchRows } from './projection.ts';
import { type RawImage, type Region, copyPixels, createImage, halve } from './raw-image.ts';

export const TILE_SIZE = 512;

/** The floor we cover in a tour someone imports: the tripod, or the logo of who made it. */
export const FLOOR_PATCH: NadirPatch = { radius: 15, feather: 3 };

export type PanoramaWriter = {
  /** Encodes a part of the image as our JPEG. */
  readonly encode: (image: RawImage, region: Region) => Promise<Uint8Array>;
  /** Stores one file of the room, by its path in the room's folder. */
  readonly write: (path: string, jpeg: Uint8Array) => Promise<void>;
  readonly tilePath: (level: number, col: number, row: number) => string;
};

const wholeOf = ({ width, height }: RawImage): Region => ({ left: 0, top: 0, width, height });

/** Cuts rows of tiles out of `image`, whose first row of tiles is `firstRow` of the level. */
const writeTiles = async (
  image: RawImage,
  level: number,
  firstRow: number,
  { encode, write, tilePath }: PanoramaWriter,
) => {
  for (let top = 0; top < image.height; top += TILE_SIZE) {
    const row = firstRow + top / TILE_SIZE;
    // One row of tiles at a time, so few encoders and few finished tiles sit in memory.
    await Promise.all(
      Array.from({ length: image.width / TILE_SIZE }, async (_, col) => {
        const region = { left: col * TILE_SIZE, top, width: TILE_SIZE, height: TILE_SIZE };
        await write(`tiles/${tilePath(level, col, row)}`, await encode(image, region));
      }),
    );
  }
};

/**
 * Writes a room's files from its six faces: `base.jpg` (2048 px), `low.jpg` (4096 px) and the tiles
 * of each level (level 0 is 4096 px wide, level 1 is 8192). The panorama is stitched and cut one row
 * of tiles at a time and never exists as a whole.
 */
const writePanorama = async (faces: CubeFaces, width: PanoramaWidth, writer: PanoramaWriter) => {
  const low = createImage(LOW_WIDTH, LOW_WIDTH / 2);
  for (let top = 0; top < width / 2; top += TILE_SIZE) {
    const strip = stitchRows(faces, width, top, TILE_SIZE);
    if (width === LOW_WIDTH) {
      copyPixels(strip, wholeOf(strip), low, { left: 0, top });
      continue;
    }
    const half = halve(strip);
    copyPixels(half, wholeOf(half), low, { left: 0, top: top / 2 });
    await writeTiles(strip, 1, top / TILE_SIZE, writer);
  }
  await writeTiles(low, 0, 0, writer);
  await writer.write('low.jpg', await writer.encode(low, wholeOf(low)));
  const base = halve(low);
  await writer.write('base.jpg', await writer.encode(base, wholeOf(base)));
};

/** Covers the floor below the camera, then writes the room. Changes the bottom face. */
export const renderRoom = async (
  faces: CubeFaces,
  width: PanoramaWidth,
  patch: NadirPatch,
  writer: PanoramaWriter,
) => {
  coverNadir(faces[5], patch);
  await writePanorama(faces, width, writer);
};
