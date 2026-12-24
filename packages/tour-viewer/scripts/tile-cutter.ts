import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OutputInfo, type Sharp } from 'sharp';
import { tilePath } from '../src/tiles.ts';

export const TILE_SIZE = 512;
export const BASE_WIDTH = 2048;
export const JPEG = { quality: 82, mozjpeg: true } as const;

/**
 * Cuts `image` resized to `width` × `width / 2` into 512 px tiles under `folder`, in the layout the
 * media worker makes (`<level>/<col>_<row>.jpg`). `overlay` is drawn on every tile. Returns the
 * number of tiles.
 */
export const writeTileLevel = async (
  image: Sharp,
  folder: string,
  level: number,
  width: number,
  overlay?: Buffer,
) => {
  await mkdir(join(folder, String(level)), { recursive: true });
  const { data, info } = await image
    .clone()
    .resize(width, width / 2)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: info.channels } };
  const jobs: Promise<OutputInfo>[] = [];
  for (let col = 0; col < width / TILE_SIZE; col++) {
    for (let row = 0; row < width / 2 / TILE_SIZE; row++) {
      const region = {
        left: col * TILE_SIZE,
        top: row * TILE_SIZE,
        width: TILE_SIZE,
        height: TILE_SIZE,
      };
      const tile = sharp(data, raw).extract(region);
      if (overlay) tile.composite([{ input: overlay }]);
      jobs.push(tile.jpeg(JPEG).toFile(join(folder, tilePath(level, col, row))));
    }
  }
  await Promise.all(jobs);
  return jobs.length;
};
