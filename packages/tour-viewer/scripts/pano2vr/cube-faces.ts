import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { type Pano2vrRoom, roomFiles } from '@uplink/pano2vr';
import { type CubeFaces, type RawImage, readCubeFaces } from '@uplink/pano2vr/images';
import sharp from 'sharp';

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

const readTile = async (file: string): Promise<RawImage> => {
  const { data, info } = await sharp(file)
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};

/** The six faces of one room, from the files of the export. */
export const readRoomFaces = (exportDir: string, room: Pano2vrRoom): Promise<CubeFaces> => {
  const files = roomFiles(room);
  return readCubeFaces(room, (index) => readTile(insideExport(exportDir, files[index] ?? '')));
};
