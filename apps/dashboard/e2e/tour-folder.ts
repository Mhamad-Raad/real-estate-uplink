import type { Page } from '@playwright/test';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const THIRDS = [0, 1, 2];

/**
 * A made-up export of two rooms, every tile the same picture, with files beside it that must stay
 * where they are. Nothing in it comes from a real house.
 */
export const writeExport = async (folder: string, tile: Buffer, xml = FIXTURE_XML) => {
  const write = async (path: string, content: string | Buffer) => {
    const at = join(folder, path);
    await mkdir(dirname(at), { recursive: true });
    await writeFile(at, content);
  };
  await write('pano.xml', xml);
  await write('index.html', '<p>not ours</p>');
  await write('media/song.mp3', 'not ours');
  for (const node of ['node2', 'node5']) {
    for (const face of [0, 1, 2, 3, 4, 5]) {
      const tiles = `tiles/${node}/cf_${String(face)}/l_1`;
      for (const col of THIRDS) {
        for (const row of THIRDS) {
          await write(`${tiles}/c_${String(col)}/tile_${String(row)}.jpg`, tile);
        }
      }
    }
  }
  return folder;
};

export const folderInput = (page: Page) => page.locator('input[data-kind="tour-folder"]');
