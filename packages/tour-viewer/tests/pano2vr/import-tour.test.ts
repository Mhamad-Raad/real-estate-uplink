import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tourWriteSchema } from '@uplink/contracts';
import { parsePanoXml } from '@uplink/pano2vr';
import { FIXTURE_XML, LOGO_COLOUR, colourAt, fixtureFace } from '@uplink/pano2vr/testing';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insideExport, readRoomFaces } from '../../scripts/pano2vr/cube-faces.ts';
import { importPano2vr, levelsFor, tourToWrite } from '../../scripts/pano2vr/import-tour.ts';
import { writeFixtureExport } from './fixture.ts';

const MEDIA = 'http://127.0.0.1:8790/private/house-9';
/** The fixture's first room alone: making panoramas is slow, and one shows all there is to see. */
const ONE_ROOM_XML = FIXTURE_XML.replace(/<panorama id="node5">[\s\S]*?<\/panorama>/, '');
let exportDir = '';
let outDir = '';

beforeAll(async () => {
  exportDir = await writeFixtureExport(ONE_ROOM_XML);
  outDir = await mkdtemp(join(tmpdir(), 'pano2vr-out-'));
});

afterAll(async () => {
  await rm(exportDir, { recursive: true, force: true });
  await rm(outDir, { recursive: true, force: true });
});

const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let largest = 0;
  for (let i = 0; i < a.length; i++)
    largest = Math.max(largest, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
  return largest;
};

const pixelOf = async (file: string, x: number, y: number) => {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return { pixel: [...data.subarray(at, at + 3)], width: info.width, height: info.height };
};

describe('readRoomFaces', () => {
  it('puts each face together from its overlapping tiles, pixel for pixel', async () => {
    const [room] = parsePanoXml(FIXTURE_XML).rooms;
    if (!room) throw new Error('The fixture has rooms.');
    const faces = await readRoomFaces(exportDir, room);
    for (const [index, face] of faces.entries()) {
      expect(distance(face.data, fixtureFace(index).data)).toBe(0);
    }
  });

  it('refuses a tile path that leaves the export folder', () => {
    expect(() => insideExport(exportDir, '../0/1/0/0.jpg')).toThrow(/leaves the export folder/);
  });

  it('asks for a name when a title is not one', async () => {
    const xml = FIXTURE_XML.replace('Bedroom / غرفة النوم', '2');
    const { rooms } = parsePanoXml(xml);
    expect(rooms[1]?.title).toBe('2');
    const folder = await mkdtemp(join(tmpdir(), 'pano2vr-names-'));
    try {
      await writeFile(join(folder, 'pano.xml'), xml);
      const options = { mediaUrl: MEDIA, nadir: { radius: 16, feather: 3 } };
      await expect(importPano2vr(folder, outDir, options)).rejects.toThrow(/node5 has no name/);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});

describe('levelsFor', () => {
  it('matches the media worker: 4096, then 8192, in 512 px tiles', () => {
    expect(levelsFor(8192)).toEqual([
      { width: 4096, cols: 8, rows: 4 },
      { width: 8192, cols: 16, rows: 8 },
    ]);
    expect(levelsFor(4096)).toEqual([{ width: 4096, cols: 8, rows: 4 }]);
  });
});

describe('tourToWrite', () => {
  const tour = tourToWrite(parsePanoXml(FIXTURE_XML), { mediaUrl: `${MEDIA}/` });

  it('makes a tour that passes the contract, with rooms, doors, start views and names', () => {
    expect(tourWriteSchema.parse(tour)).toEqual(tour);
    expect(tour.startSceneId).toBe('room-1');
    const [living, bedroom] = tour.scenes;
    expect(living).toMatchObject({
      id: 'room-1',
      name: { ckb: 'Living Room', en: 'Living Room' },
      hotspots: [],
      tiles: {
        baseUrl: `${MEDIA}/rooms/room-1/base.jpg`,
        tilesUrl: `${MEDIA}/rooms/room-1/tiles`,
        levels: [{ width: 4096, cols: 8, rows: 4 }],
      },
    });
    expect(living?.links).toHaveLength(1);
    expect(living?.links[0]?.to).toBe('room-2');
    expect(living?.links[0]?.yaw).toBeCloseTo((3 * Math.PI) / 2);
    expect(living?.initialView.yaw).toBeCloseTo(Math.PI / 6);
    expect(bedroom?.links[0]).toMatchObject({ to: 'room-1' });
    expect(bedroom?.links[0]?.yaw).toBeCloseTo(Math.PI / 2);
  });

  it('leaves out info points, sounds and user data', () => {
    const text = JSON.stringify(tour);
    for (const leak of ['example.com', '+964', 'Secret', '12.3456', 'song', 'غرفة']) {
      expect(text).not.toContain(leak);
    }
  });
});

describe('importPano2vr', () => {
  it('writes the tour and its rooms, and nothing else', async () => {
    const options = { mediaUrl: MEDIA, nadir: { radius: 15, feather: 3 } };
    const tour = await importPano2vr(exportDir, outDir, options);
    expect(tour).toEqual(tourToWrite(parsePanoXml(ONE_ROOM_XML), options));
    expect(JSON.parse(await readFile(join(outDir, 'tour.json'), 'utf8'))).toEqual(tour);
    expect((await readdir(outDir)).sort()).toEqual(['rooms', 'tour.json']);
    expect(await readdir(join(outDir, 'rooms'))).toEqual(['room-1']);
  });

  it('writes the panorama with the front in the middle, plus the base and every tile', async () => {
    const room = join(outDir, 'rooms', 'room-1');
    const middle = await pixelOf(join(room, 'panorama.jpg'), 2048, 1024);
    expect([middle.width, middle.height]).toEqual([4096, 2048]);
    expect(distance(middle.pixel, colourAt(0, 0, 1))).toBeLessThan(5);
    expect((await pixelOf(join(room, 'base.jpg'), 0, 0)).width).toBe(2048);
    expect(await readdir(join(room, 'tiles'))).toEqual(['0']);
    expect(await readdir(join(room, 'tiles', '0'))).toHaveLength(8 * 4);
  });

  it('covers the logo straight below the camera', async () => {
    const bottom = await pixelOf(join(outDir, 'rooms', 'room-1', 'panorama.jpg'), 2048, 2047);
    expect(distance(bottom.pixel, LOGO_COLOUR)).toBeGreaterThan(100);
  });
});
