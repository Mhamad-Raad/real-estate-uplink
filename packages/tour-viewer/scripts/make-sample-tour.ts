/**
 * Draws the made-up sample rooms and writes them into the mobile app as base64 JPEGs, so sample
 * tours open with no server: a 1024 px base and one 2048 px level of 512 px tiles per room. Also
 * leaves the JPEGs in `.sample-tour/` (ignored by git) to look at.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tilePath } from '@uplink/contracts';
import {
  SAMPLE_TOUR_LEVEL,
  SAMPLE_TOUR_ROOMS,
  type SampleTourRoom,
} from '@uplink/contracts/samples';
import sharp from 'sharp';
import { HEIGHT, WIDTH, roomSvg } from './sample-room-svg.ts';

const PREVIEW_DIR = fileURLToPath(new URL('../.sample-tour/', import.meta.url));
const MODULE = fileURLToPath(
  new URL('../../../apps/mobile/src/mocks/sample-tour-files.ts', import.meta.url),
);
const BASE_WIDTH = 1024;
const TILE_SIZE = WIDTH / SAMPLE_TOUR_LEVEL.cols;
const JPEG = { quality: 74, mozjpeg: true } as const;

const save = async (files: Map<string, Buffer>, name: string, data: Buffer) => {
  files.set(name, data);
  const file = join(PREVIEW_DIR, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
};

const drawRoom = async (room: SampleTourRoom, files: Map<string, Buffer>) => {
  const full = await sharp(Buffer.from(roomSvg(room)))
    .resize(WIDTH, HEIGHT)
    .png()
    .toBuffer();
  await save(files, `${room}/full.jpg`, await sharp(full).jpeg(JPEG).toBuffer());
  files.delete(`${room}/full.jpg`);
  const base = await sharp(full)
    .resize(BASE_WIDTH, BASE_WIDTH / 2)
    .jpeg(JPEG)
    .toBuffer();
  await save(files, `${room}/base.jpg`, base);
  for (let col = 0; col < SAMPLE_TOUR_LEVEL.cols; col++) {
    for (let row = 0; row < SAMPLE_TOUR_LEVEL.rows; row++) {
      const region = {
        left: col * TILE_SIZE,
        top: row * TILE_SIZE,
        width: TILE_SIZE,
        height: TILE_SIZE,
      };
      const tile = await sharp(full).extract(region).jpeg(JPEG).toBuffer();
      await save(files, `${room}/tiles/${tilePath(0, col, row)}`, tile);
    }
  }
};

const moduleText = (files: Map<string, Buffer>) => {
  const entries = [...files].map(([name, data]) => `  '${name}': '${data.toString('base64')}',`);
  return `// Made by \`pnpm --filter @uplink/tour-viewer sample-tour\`. Do not edit by hand.
// The made-up sample rooms as base64 JPEGs, keyed by \`sampleTourFile\`.

export const SAMPLE_TOUR_JPEGS: Readonly<Record<string, string>> = {
${entries.join('\n')}
};
`;
};

await rm(PREVIEW_DIR, { recursive: true, force: true });
const files = new Map<string, Buffer>();
for (const room of SAMPLE_TOUR_ROOMS) await drawRoom(room, files);
await writeFile(MODULE, moduleText(files));
const bytes = [...files.values()].reduce((sum, data) => sum + data.length, 0);
console.log(
  `${String(files.size)} files, ${String(Math.round(bytes / 1024))} KB of JPEG: ${MODULE}`,
);
