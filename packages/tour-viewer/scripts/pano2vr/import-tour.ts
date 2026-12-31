/**
 * Converts a Pano2VR export into our tour: one equirectangular panorama per room, the base image
 * and tiles the viewer loads, and a `tour.json` that passes the tour contract. Only rooms, doors,
 * start views and titles are taken; info points, sounds and user data are left behind.
 */
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import {
  PANO_XML_MAX_BYTES,
  type TileLevel,
  type TourWrite,
  tilePath,
  walkableTourSchema,
} from '@uplink/contracts';
import {
  type PanoramaWidth,
  type Pano2vrRoom,
  type Pano2vrTour,
  parsePanoXml,
  roomPanoramaWidth,
  tourFromPano2vr,
} from '@uplink/pano2vr';
import {
  type NadirPatch,
  type RawImage,
  assertNadirFits,
  renderRoom,
  stitchRows,
} from '@uplink/pano2vr/images';
import { JPEG, TILE_SIZE } from '../tile-cutter.ts';
import { checkTiles, readRoomFaces } from './cube-faces.ts';

export type ImportOptions = {
  /** Where the output folder is served, as `http://127.0.0.1:8790/private/house-1`. */
  readonly mediaUrl: string;
  /** Names by Pano2VR room id (`node3`), for rooms whose title is not a name. */
  readonly names?: ReadonlyMap<string, string>;
  readonly nadir: NadirPatch;
  readonly log?: (line: string) => void;
};

/** The tile levels the renderer writes for a panorama of this width. */
export const levelsFor = (width: PanoramaWidth): TileLevel[] =>
  [4096, 8192]
    .filter((level) => level <= width)
    .map((level) => ({ width: level, cols: level / TILE_SIZE, rows: level / 2 / TILE_SIZE }));

export const roomFolder = (outDir: string, sceneId: string) => join(outDir, 'rooms', sceneId);

/** The tour as the contract describes it, checked before any image is made. */
export const tourToWrite = (
  source: Pano2vrTour,
  { mediaUrl, names }: Pick<ImportOptions, 'mediaUrl' | 'names'>,
): TourWrite => {
  const { startSceneId, scenes } = tourFromPano2vr(source, names);
  const media = mediaUrl.replace(/\/+$/, '');
  return walkableTourSchema.parse({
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
          levels: levelsFor(roomPanoramaWidth(source.rooms[index] ?? { faceSize: 0 })),
        },
        links,
        hotspots: [],
      };
    }),
  });
};

const rawOf = ({ data, width, height }: RawImage) =>
  sharp(data, { raw: { width, height, channels: 3 } });

const writeRoom = async (
  exportDir: string,
  outDir: string,
  room: Pano2vrRoom,
  sceneId: string,
  nadir: NadirPatch,
) => {
  const faces = await readRoomFaces(exportDir, room);
  const width = roomPanoramaWidth(room);
  const folder = roomFolder(outDir, sceneId);
  let files = 0;
  await renderRoom(faces, width, nadir, {
    encode: (image, region) => rawOf(image).extract(region).jpeg(JPEG).toBuffer(),
    write: async (path, jpeg) => {
      const file = join(folder, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, jpeg);
      files += 1;
    },
    tilePath,
  });
  // The whole panorama too, with its floor covered: `cut-photos` takes the gallery photos from it.
  const panorama = stitchRows(faces, width, 0, width / 2);
  await rawOf(panorama).jpeg(JPEG).toFile(join(folder, 'panorama.jpg'));
  return files;
};

export const importPano2vr = async (
  exportDir: string,
  outDir: string,
  options: ImportOptions,
): Promise<TourWrite> => {
  const xmlFile = join(exportDir, 'pano.xml');
  if ((await stat(xmlFile)).size > PANO_XML_MAX_BYTES) throw new Error('pano.xml is too large.');
  const source = parsePanoXml(await readFile(xmlFile, 'utf8'));
  const { rooms } = source;
  const tour = tourToWrite(source, options);
  checkTiles(exportDir, rooms);
  assertNadirFits(options.nadir);
  await rm(join(outDir, 'rooms'), { recursive: true, force: true });
  for (const [index, room] of rooms.entries()) {
    const sceneId = tour.scenes[index]?.id ?? '';
    const files = await writeRoom(exportDir, outDir, room, sceneId, options.nadir);
    options.log?.(`${sceneId}: panorama and ${String(files)} files`);
  }
  await writeFile(join(outDir, 'tour.json'), `${JSON.stringify(tour, null, 2)}\n`);
  return tour;
};
