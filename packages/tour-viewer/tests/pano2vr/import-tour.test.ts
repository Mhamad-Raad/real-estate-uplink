import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tourWriteSchema } from '@uplink/contracts';
import { parsePanoXml } from '@uplink/pano2vr';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insideExport, readCubeFaces } from '../../scripts/pano2vr/cube-faces.ts';
import { importPano2vr, levelsFor, panoramaWidth } from '../../scripts/pano2vr/import-tour.ts';
import { FACE_COLOURS, LOGO_COLOUR, expectedFace, writeFixtureExport } from './fixture.ts';

const MEDIA = 'http://127.0.0.1:8790/private/house-9';
let exportDir = '';
let outDir = '';

beforeAll(async () => {
  exportDir = await writeFixtureExport();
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

describe('readCubeFaces', () => {
  it('puts each face together from its overlapping tiles, pixel for pixel', async () => {
    const [room] = parsePanoXml(FIXTURE_XML).rooms;
    if (!room) throw new Error('The fixture has rooms.');
    const faces = await readCubeFaces(exportDir, room);
    for (const [index, face] of faces.entries()) {
      expect(distance(face.data, expectedFace(index))).toBe(0);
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

describe('levelsFor and panoramaWidth', () => {
  it('match the media worker: 2048 at least, then 4096 and up in 512 px tiles', () => {
    expect(panoramaWidth(288)).toBe(2048);
    expect(panoramaWidth(2000)).toBe(8192);
    expect(panoramaWidth(10_000)).toBe(16_384);
    expect(levelsFor(8192)).toEqual([
      { width: 4096, cols: 8, rows: 4 },
      { width: 8192, cols: 16, rows: 8 },
    ]);
    expect(levelsFor(2048)).toEqual([{ width: 2048, cols: 4, rows: 2 }]);
  });
});

describe('importPano2vr', () => {
  it('writes a tour that passes the contract, with rooms, doors, start views and names', async () => {
    const tour = await importPano2vr(exportDir, outDir, {
      mediaUrl: MEDIA,
      nadir: { radius: 20, feather: 2 },
    });
    const written: unknown = JSON.parse(await readFile(join(outDir, 'tour.json'), 'utf8'));
    expect(tourWriteSchema.parse(written)).toEqual(tour);
    expect(tour.startSceneId).toBe('room-1');
    const [living, bedroom] = tour.scenes;
    expect(living).toMatchObject({
      id: 'room-1',
      name: { ckb: 'Living Room', en: 'Living Room' },
      hotspots: [],
      tiles: {
        baseUrl: `${MEDIA}/rooms/room-1/base.jpg`,
        tilesUrl: `${MEDIA}/rooms/room-1/tiles`,
        levels: [{ width: 2048, cols: 4, rows: 2 }],
      },
    });
    expect(living?.links).toHaveLength(1);
    expect(living?.links[0]?.to).toBe('room-2');
    expect(living?.links[0]?.yaw).toBeCloseTo((3 * Math.PI) / 2);
    expect(living?.initialView.yaw).toBeCloseTo(Math.PI / 6);
    expect(bedroom?.links[0]).toMatchObject({ to: 'room-1' });
    expect(bedroom?.links[0]?.yaw).toBeCloseTo(Math.PI / 2);
  });

  it('leaves out info points, sounds and user data', async () => {
    const text = await readFile(join(outDir, 'tour.json'), 'utf8');
    for (const leak of ['example.com', '+964', 'Secret', '12.3456', 'song', 'غرفة']) {
      expect(text).not.toContain(leak);
    }
    expect((await readdir(outDir)).sort()).toEqual(['rooms', 'tour.json']);
  });

  it('writes the panorama with the front in the middle, plus the base and every tile', async () => {
    const room = join(outDir, 'rooms', 'room-1');
    const middle = await pixelOf(join(room, 'panorama.jpg'), 1024, 512);
    expect([middle.width, middle.height]).toEqual([2048, 1024]);
    const [red = 0, green = 0, blue = 0] = middle.pixel;
    const [frontRed, frontGreen, frontBlue] = FACE_COLOURS[0];
    expect(red).toBeGreaterThan(frontRed - 50);
    expect(distance([green, blue], [frontGreen, frontBlue])).toBeLessThan(20);
    expect((await pixelOf(join(room, 'base.jpg'), 0, 0)).width).toBe(2048);
    expect((await readdir(join(room, 'tiles', '0'))).sort()).toEqual(
      ['0_0', '0_1', '1_0', '1_1', '2_0', '2_1', '3_0', '3_1'].map((name) => `${name}.jpg`),
    );
  });

  it('covers the logo straight below the camera', async () => {
    const bottom = await pixelOf(join(outDir, 'rooms', 'room-1', 'panorama.jpg'), 1024, 1023);
    expect(distance(bottom.pixel, LOGO_COLOUR)).toBeGreaterThan(100);
  });
});
