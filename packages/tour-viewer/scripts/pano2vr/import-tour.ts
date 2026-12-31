/**
 * Converts a Pano2VR export into our tour: one equirectangular panorama per room, the base image
 * and tiles the viewer loads, and a `tour.json` that passes the tour contract. Only rooms, doors,
 * start views and titles are taken; info points, sounds and user data are left behind.
 */
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { type TileLevel, type TourWrite, tourWriteSchema } from '@uplink/contracts';
import {
  MAX_XML_BYTES,
  type Pano2vrRoom,
  type Pano2vrTour,
  parsePanoXml,
  tourFromPano2vr,
} from '@uplink/pano2vr';
import { BASE_WIDTH, JPEG, TILE_SIZE, writeTileLevel } from '../tile-cutter.ts';
import { checkTiles, readCubeFaces } from './cube-faces.ts';
import { type NadirPatch, assertNadirFits, coverNadir } from './nadir.ts';
import { cubeToEquirect } from './projection.ts';

export type ImportOptions = {
  /** Where the output folder is served, as `http://127.0.0.1:8790/private/house-1`. */
  readonly mediaUrl: string;
  /** Names by Pano2VR room id (`node3`), for rooms whose title is not a name. */
  readonly names?: ReadonlyMap<string, string>;
  readonly nadir: NadirPatch;
  readonly log?: (line: string) => void;
};

/** The smallest level is 4096 wide, as the media worker makes them; small faces get one level. */
const SMALLEST_LEVEL = 4096;

/** Larger panoramas would need gigabytes of memory to stitch. */
const MAX_WIDTH = 16_384;

/** A power of two at least as wide as the four side faces, so no detail is lost. */
export const panoramaWidth = (faceSize: number) =>
  Math.min(MAX_WIDTH, Math.max(BASE_WIDTH, 2 ** Math.ceil(Math.log2(faceSize * 4))));

export const levelsFor = (width: number): TileLevel[] => {
  const levels: TileLevel[] = [];
  for (let level = Math.min(width, SMALLEST_LEVEL); level <= width; level *= 2) {
    levels.push({ width: level, cols: level / TILE_SIZE, rows: level / 2 / TILE_SIZE });
  }
  return levels;
};

export const roomFolder = (outDir: string, sceneId: string) => join(outDir, 'rooms', sceneId);

/** The tour as the contract describes it, checked before any image is made. */
const tourToWrite = (
  source: Pano2vrTour,
  { mediaUrl, names }: Pick<ImportOptions, 'mediaUrl' | 'names'>,
): TourWrite => {
  const { startSceneId, scenes } = tourFromPano2vr(source, names);
  const media = mediaUrl.replace(/\/+$/, '');
  return tourWriteSchema.parse({
    startSceneId,
    scenes: scenes.map(({ id, roomId, name, initialView, links }, index) => {
      if (name === null) throw new Error(`Room ${roomId} has no name. Give one with --names.`);
      return {
        id,
        // English only for now: Kurdish is required, so it repeats the English name.
        name: { ckb: name, en: name },
        floor: 0,
        initialView,
        tiles: {
          baseUrl: `${media}/rooms/${id}/base.jpg`,
          tilesUrl: `${media}/rooms/${id}/tiles`,
          levels: levelsFor(panoramaWidth(source.rooms[index]?.faceSize ?? 0)),
        },
        links,
        hotspots: [],
      };
    }),
  });
};

const writeRoom = async (
  exportDir: string,
  outDir: string,
  room: Pano2vrRoom,
  sceneId: string,
  nadir: NadirPatch,
) => {
  const faces = await readCubeFaces(exportDir, room);
  coverNadir(faces[5], nadir);
  const width = panoramaWidth(room.faceSize);
  const panorama = cubeToEquirect(faces, width);
  const image = sharp(panorama.data, { raw: { width, height: width / 2, channels: 3 } });
  const folder = roomFolder(outDir, sceneId);
  await mkdir(join(folder, 'tiles'), { recursive: true });
  await image.clone().jpeg(JPEG).toFile(join(folder, 'panorama.jpg'));
  await image
    .clone()
    .resize(BASE_WIDTH, BASE_WIDTH / 2)
    .jpeg(JPEG)
    .toFile(join(folder, 'base.jpg'));
  let tiles = 0;
  for (const [level, { width: levelWidth }] of levelsFor(width).entries()) {
    tiles += await writeTileLevel(image, join(folder, 'tiles'), level, levelWidth);
  }
  return tiles;
};

export const importPano2vr = async (
  exportDir: string,
  outDir: string,
  options: ImportOptions,
): Promise<TourWrite> => {
  const xmlFile = join(exportDir, 'pano.xml');
  if ((await stat(xmlFile)).size > MAX_XML_BYTES) throw new Error('pano.xml is too large.');
  const source = parsePanoXml(await readFile(xmlFile, 'utf8'));
  const { rooms } = source;
  const tour = tourToWrite(source, options);
  checkTiles(exportDir, rooms);
  assertNadirFits(options.nadir);
  await rm(join(outDir, 'rooms'), { recursive: true, force: true });
  for (const [index, room] of rooms.entries()) {
    const sceneId = tour.scenes[index]?.id ?? '';
    const tiles = await writeRoom(exportDir, outDir, room, sceneId, options.nadir);
    options.log?.(`${sceneId}: panorama, base and ${String(tiles)} tiles`);
  }
  await writeFile(join(outDir, 'tour.json'), `${JSON.stringify(tour, null, 2)}\n`);
  return tour;
};
