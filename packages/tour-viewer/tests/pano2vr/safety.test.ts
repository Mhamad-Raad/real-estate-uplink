import { mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parsePanoXml } from '@uplink/pano2vr';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkTiles, insideExport } from '../../scripts/pano2vr/cube-faces.ts';
import { importPano2vr } from '../../scripts/pano2vr/import-tour.ts';
import { writeFixtureExport } from './fixture.ts';

const OPTIONS = {
  mediaUrl: 'http://127.0.0.1:8790/private/house-9',
  nadir: { radius: 16, feather: 3 },
};
const FIRST_TILE = join('tiles', 'node2', 'cf_0', 'l_1', 'c_0', 'tile_0.jpg');
let exportDir = '';
let outDir = '';

const firstRoom = () => {
  const [room] = parsePanoXml(FIXTURE_XML).rooms;
  if (!room) throw new Error('The fixture has rooms.');
  return room;
};

beforeAll(async () => {
  exportDir = await writeFixtureExport();
  outDir = await mkdtemp(join(tmpdir(), 'pano2vr-safety-'));
});

afterAll(async () => {
  await rm(exportDir, { recursive: true, force: true });
  await rm(outDir, { recursive: true, force: true });
});

describe('tiles', () => {
  it('refuses a tile that is a link to a file outside the export folder', async () => {
    const outside = join(outDir, 'outside.jpg');
    const tile = join(exportDir, FIRST_TILE);
    const original = await readFile(tile);
    await writeFile(outside, original);
    await unlink(tile);
    await symlink(outside, tile);
    try {
      expect(() => insideExport(exportDir, FIRST_TILE)).toThrow(/leaves the export folder/);
    } finally {
      await unlink(tile);
      await writeFile(tile, original);
    }
  });

  it('checks every tile, and the nadir patch, before the old output is removed', async () => {
    const keep = join(outDir, 'rooms', 'room-1', 'keep.txt');
    await mkdir(join(outDir, 'rooms', 'room-1'), { recursive: true });
    await writeFile(keep, 'old output');
    const tile = join(exportDir, FIRST_TILE);
    const original = await readFile(tile);
    await unlink(tile);
    try {
      expect(() => {
        checkTiles(exportDir, [firstRoom()]);
      }).toThrow(/ENOENT/);
      await expect(importPano2vr(exportDir, outDir, OPTIONS)).rejects.toThrow(/ENOENT/);
    } finally {
      await writeFile(tile, original);
    }
    const badNadir = { ...OPTIONS, nadir: { radius: 41, feather: 3 } };
    await expect(importPano2vr(exportDir, outDir, badNadir)).rejects.toThrow(/must fit/);
    expect(await readFile(keep, 'utf8')).toBe('old output');
  });
});
