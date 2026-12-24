/**
 * Converts a Pano2VR export into our tour: one equirectangular panorama per room, the base image
 * and tiles the viewer loads, and a `tour.json` that passes the tour contract. Only rooms, doors,
 * start views and titles are taken; info points, sounds and user data are left behind.
 */
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { type TileLevel, type TourWrite, tourWriteSchema } from '@uplink/contracts';
import { BASE_WIDTH, JPEG, TILE_SIZE, writeTileLevel } from '../tile-cutter.ts';
import { checkTiles, readCubeFaces } from './cube-faces.ts';
import { directionFromPano2vr } from './directions.ts';
import { type NadirPatch, assertNadirFits, coverNadir } from './nadir.ts';
import { MAX_XML_BYTES, type Pano2vrRoom, parsePanoXml } from './pano-xml.ts';
import { cubeToEquirect } from './projection.ts';
import { roomNames } from './room-names.ts';

export type ImportOptions = {
  /** Where the output folder is served, as `http://127.0.0.1:8790/private/house-1`. */
  readonly mediaUrl: string;
  /** Names by Pano2VR room id (`node3`), for rooms whose title is not a name. */
  readonly names?: Readonly<Record<string, string>>;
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

export const sceneIdOf = (index: number) => `room-${String(index + 1)}`;
export const roomFolder = (outDir: string, sceneId: string) => join(outDir, 'rooms', sceneId);

/** The tour as the contract describes it, checked before any image is made. */
export const tourFromPano2vr = (
  rooms: readonly Pano2vrRoom[],
  startId: string,
  options: Pick<ImportOptions, 'mediaUrl' | 'names'>,
): TourWrite => {
  const ids = new Map(rooms.map(({ id }, index) => [id, sceneIdOf(index)]));
  const names = roomNames(rooms, options.names);
  const media = options.mediaUrl.replace(/\/+$/, '');
  const sceneOf = (id: string) => ids.get(id) ?? '';
  return tourWriteSchema.parse({
    startSceneId: sceneOf(startId),
    scenes: rooms.map((room) => {
      const id = sceneOf(room.id);
      const name = names.get(room.id) ?? '';
      return {
        id,
        // English only for now: Kurdish is required, so it repeats the English name.
        name: { ckb: name, en: name },
        floor: 0,
        initialView: directionFromPano2vr(room.start),
        tiles: {
          baseUrl: `${media}/rooms/${id}/base.jpg`,
          tilesUrl: `${media}/rooms/${id}/tiles`,
          levels: levelsFor(panoramaWidth(room.faceSize)),
        },
        links: room.links.map((link) => ({ to: sceneOf(link.to), ...directionFromPano2vr(link) })),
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
  const { startId, rooms } = parsePanoXml(await readFile(xmlFile, 'utf8'));
  const tour = tourFromPano2vr(rooms, startId, options);
  checkTiles(exportDir, rooms);
  assertNadirFits(options.nadir);
  await rm(join(outDir, 'rooms'), { recursive: true, force: true });
  for (const [index, room] of rooms.entries()) {
    const sceneId = sceneIdOf(index);
    const tiles = await writeRoom(exportDir, outDir, room, sceneId, options.nadir);
    options.log?.(`${sceneId}: panorama, base and ${String(tiles)} tiles`);
  }
  await writeFile(join(outDir, 'tour.json'), `${JSON.stringify(tour, null, 2)}\n`);
  return tour;
};
