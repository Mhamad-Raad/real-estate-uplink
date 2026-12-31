import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { type Pano2vrRoom, roomFiles } from '@uplink/pano2vr';
import sharp from 'sharp';
import { type CubeFaces, type RawImage, createImage } from './projection.ts';

const CHANNELS = 3;
const FACE_COUNT = 6;

const leaves = (root: string, file: string) => {
  const between = relative(root, file);
  return between === '' || between.startsWith(`..${sep}`) || isAbsolute(between);
};

/** A room's file below the export folder, refused when it would leave it, also through a link. */
export const insideExport = (exportDir: string, path: string) => {
  const root = resolve(exportDir);
  const file = resolve(root, path);
  if (leaves(root, file) || leaves(realpathSync.native(root), realpathSync.native(file))) {
    throw new Error(`Tile path leaves the export folder.`);
  }
  return file;
};

/** Every tile of every room, checked before anything is written or removed. */
export const checkTiles = (exportDir: string, rooms: readonly Pano2vrRoom[]) => {
  for (const room of rooms) {
    for (const path of roomFiles(room)) insideExport(exportDir, path);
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
  const files = roomFiles(room).slice(face * count * count);
  for (let col = 0; col < count; col++) {
    for (let row = 0; row < count; row++) {
      const { data, info } = await sharp(insideExport(exportDir, files[col * count + row] ?? ''))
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
