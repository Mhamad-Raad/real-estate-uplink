/**
 * Draws 10 made-up rooms as 8192 × 4096 panoramas and cuts each into the files the media worker
 * will make: a 2048 × 1024 base and two levels of 512 px tiles. Each room has its own colour, a
 * grid on the tile edges and labels, so seams and tile loading are easy to see.
 */
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OutputInfo, type Sharp } from 'sharp';
import { tilePath } from '../src/tiles.ts';
import {
  BASE_WIDTH,
  LEVEL_WIDTHS,
  ROOM_COUNT,
  TEST_TOUR_DIR,
  TILE_SIZE,
  roomId,
} from './test-tour-layout.ts';

const FULL_WIDTH = LEVEL_WIDTHS[LEVEL_WIDTHS.length - 1] ?? 8192;
const FULL_HEIGHT = FULL_WIDTH / 2;
const JPEG = { quality: 82, mozjpeg: true } as const;

const gridLines = () => {
  const lines: string[] = [];
  for (let x = 0; x <= FULL_WIDTH; x += TILE_SIZE) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${FULL_HEIGHT}" />`);
  }
  for (let y = 0; y <= FULL_HEIGHT; y += TILE_SIZE) {
    lines.push(`<line x1="0" y1="${y}" x2="${FULL_WIDTH}" y2="${y}" />`);
  }
  return lines.join('');
};

const tileLabels = () => {
  const labels: string[] = [];
  for (let col = 0; col < FULL_WIDTH / TILE_SIZE; col++) {
    for (let row = 0; row < FULL_HEIGHT / TILE_SIZE; row++) {
      const x = col * TILE_SIZE + TILE_SIZE / 2;
      const y = row * TILE_SIZE + TILE_SIZE / 2 + 20;
      labels.push(`<text x="${x}" y="${y}" font-size="56">${col},${row}</text>`);
    }
  }
  return labels.join('');
};

const roomSvg = (index: number) => {
  const hue = Math.round((index * 360) / ROOM_COUNT);
  const names = [0, 1, 2, 3]
    .map((quarter) => {
      const x = (quarter + 0.5) * (FULL_WIDTH / 4);
      return `<text x="${x}" y="${FULL_HEIGHT / 2 - 160}" font-size="300" font-weight="700">ROOM ${index + 1}</text>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FULL_WIDTH}" height="${FULL_HEIGHT}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="hsl(${hue} 60% 75%)" />
      <stop offset="0.5" stop-color="hsl(${hue} 45% 45%)" />
      <stop offset="1" stop-color="hsl(${hue} 50% 18%)" />
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)" />
    <rect y="${FULL_HEIGHT / 2 - 6}" width="100%" height="12" fill="#fff" opacity="0.8" />
    <g stroke="#000" stroke-opacity="0.45" stroke-width="4">${gridLines()}</g>
    <g fill="#fff" font-family="Helvetica, Arial, sans-serif" text-anchor="middle">${names}${tileLabels()}</g>
  </svg>`;
};

/** A corner mark that says which level a tile came from. */
const levelMark = (level: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_SIZE}" height="${TILE_SIZE}">
      <rect x="8" y="8" width="96" height="56" rx="8" fill="${level === 0 ? '#f59e0b' : '#22c55e'}" />
      <text x="56" y="48" font-size="36" font-family="Helvetica, Arial, sans-serif" font-weight="700"
        text-anchor="middle" fill="#000">L${level}</text>
    </svg>`,
  );

const writeLevel = async (image: Sharp, folder: string, level: number, width: number) => {
  await mkdir(join(folder, String(level)), { recursive: true });
  const { data, info } = await image
    .clone()
    .resize(width, width / 2)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const raw = { raw: { width: info.width, height: info.height, channels: info.channels } };
  const mark = levelMark(level);
  const jobs: Promise<OutputInfo>[] = [];
  for (let col = 0; col < width / TILE_SIZE; col++) {
    for (let row = 0; row < width / 2 / TILE_SIZE; row++) {
      const file = join(folder, tilePath(level, col, row));
      const region = {
        left: col * TILE_SIZE,
        top: row * TILE_SIZE,
        width: TILE_SIZE,
        height: TILE_SIZE,
      };
      jobs.push(
        sharp(data, raw)
          .extract(region)
          .composite([{ input: mark }])
          .jpeg(JPEG)
          .toFile(file),
      );
    }
  }
  await Promise.all(jobs);
  return jobs.length;
};

const makeRoom = async (index: number) => {
  const folder = join(TEST_TOUR_DIR, roomId(index));
  await mkdir(join(folder, 'tiles'), { recursive: true });
  const full = sharp(
    await sharp(Buffer.from(roomSvg(index)))
      .png()
      .toBuffer(),
  );
  await full
    .clone()
    .resize(BASE_WIDTH, BASE_WIDTH / 2)
    .jpeg(JPEG)
    .toFile(join(folder, 'base.jpg'));
  let tiles = 0;
  for (const [level, width] of LEVEL_WIDTHS.entries()) {
    tiles += await writeLevel(full, join(folder, 'tiles'), level, width);
  }
  console.log(`${roomId(index)}: base and ${tiles} tiles`);
};

await rm(TEST_TOUR_DIR, { recursive: true, force: true });
for (let index = 0; index < ROOM_COUNT; index++) await makeRoom(index);
console.log(`Done: ${TEST_TOUR_DIR}`);
