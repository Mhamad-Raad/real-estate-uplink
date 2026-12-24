import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import sharp from 'sharp';
import type { Pano2vrRoom } from './pano-xml.ts';
import { type CubeFaces, type RawImage, createImage } from './projection.ts';

const CHANNELS = 3;
const FACE_COUNT = 6;

const leaves = (root: string, file: string) => {
  const between = relative(root, file);
  return between === '' || between.startsWith(`..${sep}`) || isAbsolute(between);
};

/** The file of one tile, refused when it would leave the export folder, also through a link. */
export const tileFile = (
  exportDir: string,
  room: Pano2vrRoom,
  face: number,
  col: number,
  row: number,
) => {
  const root = resolve(exportDir);
  const file = resolve(
    root,
    room.tileUrl
      .replace('%c', String(face))
      .replace('%l', String(room.level))
      .replace('%x', String(col))
      .replace('%y', String(row)),
  );
  if (leaves(root, file) || leaves(realpathSync.native(root), realpathSync.native(file))) {
    throw new Error(`Tile path leaves the export folder.`);
  }
  return file;
};

/** Every tile of every room, checked before anything is written or removed. */
export const checkTiles = (exportDir: string, rooms: readonly Pano2vrRoom[]) => {
  for (const room of rooms) {
    const count = Math.ceil(room.faceSize / room.tileSize);
    for (let face = 0; face < FACE_COUNT; face++) {
      for (let col = 0; col < count; col++) {
        for (let row = 0; row < count; row++) tileFile(exportDir, room, face, col, row);
      }
    }
  }
};

const copyInto = (
  target: RawImage,
  tile: Buffer,
  tileWidth: number,
  from: { x: number; y: number },
  to: { x: number; y: number; width: number; height: number },
) => {
  for (let row = 0; row < to.height; row++) {
    const start = ((from.y + row) * tileWidth + from.x) * CHANNELS;
    target.data.set(
      tile.subarray(start, start + to.width * CHANNELS),
      ((to.y + row) * target.width + to.x) * CHANNELS,
    );
  }
};

/**
 * One cube face at the largest level, put together from its tiles. Tiles after the first in a
 * row or column start with `overlap` pixels that repeat their neighbour's edge.
 */
const readFace = async (exportDir: string, room: Pano2vrRoom, face: number) => {
  const { faceSize, tileSize, overlap } = room;
  const image = createImage(faceSize, faceSize);
  const count = Math.ceil(faceSize / tileSize);
  for (let col = 0; col < count; col++) {
    for (let row = 0; row < count; row++) {
      const { data, info } = await sharp(tileFile(exportDir, room, face, col, row))
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      const from = { x: col > 0 ? overlap : 0, y: row > 0 ? overlap : 0 };
      const to = {
        x: col * tileSize,
        y: row * tileSize,
        width: Math.min(tileSize, faceSize - col * tileSize),
        height: Math.min(tileSize, faceSize - row * tileSize),
      };
      if (info.width < from.x + to.width || info.height < from.y + to.height) {
        throw new Error(`A tile of ${room.id} is smaller than its place in the face.`);
      }
      copyInto(image, data, info.width, from, to);
    }
  }
  return image;
};

export const readCubeFaces = async (exportDir: string, room: Pano2vrRoom): Promise<CubeFaces> => {
  const faces = await Promise.all(
    Array.from({ length: FACE_COUNT }, (_, face) => readFace(exportDir, room, face)),
  );
  const [front, right, back, left, up, down] = faces;
  if (!front || !right || !back || !left || !up || !down) throw new Error('A face is missing.');
  return [front, right, back, left, up, down];
};
