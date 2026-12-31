import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOUR_LIMITS } from '@uplink/contracts';
import { parsePanoXml, roomFiles } from '@uplink/pano2vr';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { testExportXml, writeTestExport } from '../../scripts/pano2vr/test-export.ts';

describe('testExportXml', () => {
  it('makes tours that can be read, of one room up to the most we take', () => {
    for (const count of [1, 2, 3, 25, TOUR_LIMITS.scenes]) {
      const { rooms } = parsePanoXml(testExportXml(count));
      expect(rooms).toHaveLength(count);
      expect(rooms.every(({ links }) => links.length > 0 || count === 1)).toBe(true);
    }
  });

  it('leaves some rooms without a name', () => {
    const { rooms } = parsePanoXml(testExportXml(8));
    expect(rooms.map(({ title }) => title === '')).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      true,
    ]);
  });
});

describe('writeTestExport', () => {
  it('writes every tile the tour names, and never over a folder that is there', async () => {
    const parent = await mkdtemp(join(tmpdir(), 'uplink-test-export-'));
    try {
      const folder = join(parent, 'export');
      await writeTestExport(folder, 1);
      const { rooms } = parsePanoXml(await readFile(join(folder, 'pano.xml'), 'utf8'));
      const files = rooms.flatMap((room) => roomFiles(room));
      const sizes = await Promise.all(
        files.map(async (file) => (await sharp(join(folder, file)).metadata()).width),
      );
      expect(new Set(sizes)).toEqual(new Set([502]));
      await expect(writeTestExport(folder, 1)).rejects.toThrow('EEXIST');
    } finally {
      await rm(parent, { recursive: true });
    }
  });
});
