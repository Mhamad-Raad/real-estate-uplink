import { describe, expect, it } from 'vitest';
import { readCubeFaces, tileImageSize } from '../../src/images/cube-faces.ts';
import { FLOOR_PATCH, renderRoom } from '../../src/images/panorama.ts';
import { type CubeFaces, directionOf, stitchRows } from '../../src/images/projection.ts';
import { type RawImage, copyPixels, createImage, halve } from '../../src/images/raw-image.ts';
import { roomPanoramaWidth } from '../../src/panorama-width.ts';
import {
  FIXTURE_FACTS,
  LOGO_COLOUR,
  colourAt,
  fixtureFace,
  fixtureTile,
} from '../../src/testing.ts';

const facesOf = (size: number): CubeFaces => [
  fixtureFace(0, size),
  fixtureFace(1, size),
  fixtureFace(2, size),
  fixtureFace(3, size),
  fixtureFace(4, size),
  fixtureFace(5, size),
];

/** Where a part starts in the whole panorama, and how wide that is. */
type Place = { readonly left: number; readonly top: number; readonly width: number };

/**
 * The largest difference to the room's own colours, down to a pitch above the logo. `step` looks at
 * every so many rows and columns of a large image, which may be a part of the panorama.
 */
const worstPixel = (
  image: RawImage,
  lowestPitch: number,
  step = 1,
  { left, top, width }: Place = { left: 0, top: 0, width: image.width },
) => {
  let worst = { difference: 0, yaw: 0, pitch: 0 };
  for (let row = 0; row < image.height; row += step) {
    const pitch = Math.PI / 2 - ((top + row + 0.5) / (width / 2)) * Math.PI;
    if (pitch < lowestPitch) break;
    for (let col = 0; col < image.width; col += step) {
      const yaw = ((left + col + 0.5) / width) * 2 * Math.PI - Math.PI;
      const { x, y, z } = directionOf(yaw, pitch);
      const expected = colourAt(x, y, z);
      for (const [channel, value] of expected.entries()) {
        const at = (row * image.width + col) * 3 + channel;
        const difference = Math.abs((image.data[at] ?? 0) - value);
        if (difference > worst.difference) worst = { difference, yaw, pitch };
      }
    }
  }
  return worst;
};

const LOGO_EDGE = (-76 * Math.PI) / 180;

describe('a stitched room', () => {
  const faces = facesOf(288);

  it('shows in every direction what is there: all faces, their seams, straight up, and yaw', () => {
    expect(worstPixel(stitchRows(faces, 1024, 0, 512), LOGO_EDGE).difference).toBeLessThanOrEqual(
      2,
    );
  });

  it('would not pass with a face in the wrong place or turned round', () => {
    const [front, right, back, left, up, down] = faces;
    const swapped: CubeFaces = [front, left, back, right, up, down];
    expect(worstPixel(stitchRows(swapped, 256, 0, 128), LOGO_EDGE).difference).toBeGreaterThan(100);
    const turned = createImage(up.width, up.height);
    for (let row = 0; row < up.height; row++) {
      const from = { left: 0, top: row, width: up.width, height: 1 };
      copyPixels(up, from, turned, { left: 0, top: up.height - 1 - row });
    }
    const upsideDown: CubeFaces = [front, right, back, left, turned, down];
    expect(worstPixel(stitchRows(upsideDown, 256, 0, 128), LOGO_EDGE).difference).toBeGreaterThan(
      100,
    );
  });

  it('is the same in strips as in one piece', () => {
    const whole = stitchRows(faces, 512, 0, 256);
    const strip = stitchRows(faces, 512, 64, 64);
    expect(strip.data).toEqual(whole.data.subarray(64 * 512 * 3, 128 * 512 * 3));
  });
});

describe('readCubeFaces', () => {
  it('puts the faces together from overlapping tiles, pixel for pixel', async () => {
    const source = facesOf(288);
    const faces = await readCubeFaces(FIXTURE_FACTS, (_, place) =>
      Promise.resolve(fixtureTile(source[place.face] ?? createImage(1, 1), place)),
    );
    for (const [index, face] of faces.entries()) expect(face.data).toEqual(source[index]?.data);
  });

  it('refuses a tile of another size', async () => {
    const read = () => Promise.resolve(createImage(64, 64));
    await expect(readCubeFaces(FIXTURE_FACTS, read)).rejects.toThrow(/size of its place/);
  });

  it('expects the overlap on every side, as real exports have it', () => {
    const facts = { faceSize: 1700, tileSize: 510, overlap: 1 };
    const sizeOf = (col: number, row: number) => tileImageSize(facts, { face: 0, col, row });
    expect(sizeOf(0, 0)).toEqual({ width: 512, height: 512 });
    expect(sizeOf(1, 2)).toEqual({ width: 512, height: 512 });
    expect(sizeOf(3, 0)).toEqual({ width: 172, height: 512 });
  });
});

describe('halve', () => {
  it('averages each four pixels', () => {
    const image: RawImage = {
      width: 2,
      height: 2,
      data: Uint8Array.from([0, 10, 255, 0, 20, 255, 0, 30, 255, 2, 40, 255]),
    };
    expect(halve(image)).toEqual({ width: 1, height: 1, data: Uint8Array.from([1, 25, 255]) });
  });
});

// The one full-size room here; the API's test of a room pack covers the smaller width. A busy machine
// takes longer than the default five seconds.
const LONG = { timeout: 30_000 };

describe('renderRoom', () => {
  const LOWEST = (-70 * Math.PI) / 180;

  it('writes both levels, the low and the base image, all of the same room', LONG, async () => {
    const parts = new Map<Uint8Array, RawImage>();
    const files = new Map<string, RawImage>();
    await renderRoom(facesOf(288), 8192, FLOOR_PATCH, {
      encode: (image, region) => {
        const part = createImage(region.width, region.height);
        copyPixels(image, region, part, { left: 0, top: 0 });
        parts.set(part.data, part);
        return Promise.resolve(part.data);
      },
      write: (path, data) => {
        files.set(path, parts.get(data) ?? createImage(1, 1));
        return Promise.resolve();
      },
      tilePath: (level, col, row) => `${String(level)}/${String(col)}_${String(row)}.jpg`,
    });
    expect(files.size).toBe(2 + 8 * 4 + 16 * 8);
    const sizes = (path: string) => [files.get(path)?.width, files.get(path)?.height];
    expect(sizes('base.jpg')).toEqual([2048, 1024]);
    expect(sizes('low.jpg')).toEqual([4096, 2048]);
    const base = files.get('base.jpg') ?? createImage(2, 1);
    expect(worstPixel(base, LOWEST, 9).difference).toBeLessThanOrEqual(2);
    for (const [level, cols] of [
      [0, 8],
      [1, 16],
    ] as const) {
      for (let at = 0; at < (cols * cols) / 2; at++) {
        const [col, row] = [at % cols, Math.floor(at / cols)];
        const path = `tiles/${String(level)}/${String(col)}_${String(row)}.jpg`;
        expect(sizes(path), path).toEqual([512, 512]);
        const place = { left: col * 512, top: row * 512, width: cols * 512 };
        const tile = files.get(path) ?? createImage(1, 1);
        // 73 goes into 511 seven times, so the first and last row and column are looked at.
        expect(worstPixel(tile, LOWEST, 73, place).difference, path).toBeLessThanOrEqual(2);
      }
    }
    const bottom = base.data.subarray(-3);
    expect(Math.abs((bottom[0] ?? 0) - LOGO_COLOUR[0])).toBeGreaterThan(100);
  });
});

describe('roomPanoramaWidth', () => {
  it('is 8192 unless four small faces have less detail', () => {
    expect(roomPanoramaWidth({ faceSize: 288 })).toBe(4096);
    expect(roomPanoramaWidth({ faceSize: 1024 })).toBe(4096);
    expect(roomPanoramaWidth({ faceSize: 1025 })).toBe(8192);
    expect(roomPanoramaWidth({ faceSize: 2000 })).toBe(8192);
    expect(roomPanoramaWidth({ faceSize: 4096 })).toBe(8192);
  });
});
