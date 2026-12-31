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

/**
 * The largest difference to the room's own colours, down to a pitch above the logo. `step` looks at
 * every so many rows and columns of a large image.
 */
const worstPixel = (image: RawImage, lowestPitch: number, step = 1) => {
  let worst = { difference: 0, yaw: 0, pitch: 0 };
  for (let row = 0; row < image.height; row += step) {
    const pitch = Math.PI / 2 - ((row + 0.5) / image.height) * Math.PI;
    if (pitch < lowestPitch) break;
    for (let col = 0; col < image.width; col += step) {
      const yaw = ((col + 0.5) / image.width) * 2 * Math.PI - Math.PI;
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
    // The sizes in a real export: 2000 px faces in tiles of 510 px with 1 px overlap.
    const facts = { faceSize: 2000, tileSize: 510, overlap: 1 };
    const sizeOf = (col: number, row: number) => tileImageSize(facts, { face: 0, col, row });
    expect(sizeOf(0, 0)).toEqual({ width: 512, height: 512 });
    expect(sizeOf(1, 2)).toEqual({ width: 512, height: 512 });
    expect(sizeOf(3, 0)).toEqual({ width: 472, height: 512 });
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

// Real stitching of a whole room: a busy machine takes longer than the default five seconds.
const LONG = { timeout: 30_000 };

describe('renderRoom', () => {
  const render = async (width: 4096 | 8192) => {
    const files = new Map<string, RawImage>();
    let encoded: RawImage = createImage(1, 1);
    const waiting = new Map<Uint8Array, RawImage>();
    await renderRoom(facesOf(288), width, FLOOR_PATCH, {
      encode: (image, region) => {
        encoded = createImage(region.width, region.height);
        copyPixels(image, region, encoded, { left: 0, top: 0 });
        waiting.set(encoded.data, encoded);
        return Promise.resolve(encoded.data);
      },
      write: (path, data) => {
        const image = waiting.get(data);
        if (image) files.set(path, image);
        return Promise.resolve();
      },
      tilePath: (level, col, row) => `${String(level)}/${String(col)}_${String(row)}.jpg`,
    });
    return files;
  };

  it('writes both levels, the low and the base image, all of the same room', LONG, async () => {
    const files = await render(8192);
    expect(files.size).toBe(2 + 8 * 4 + 16 * 8);
    const sizes = (path: string) => [files.get(path)?.width, files.get(path)?.height];
    expect(sizes('base.jpg')).toEqual([2048, 1024]);
    expect(sizes('low.jpg')).toEqual([4096, 2048]);
    expect(sizes('tiles/1/15_7.jpg')).toEqual([512, 512]);
    const base = files.get('base.jpg') ?? createImage(2, 1);
    expect(worstPixel(base, (-70 * Math.PI) / 180, 3).difference).toBeLessThanOrEqual(2);
    for (const [level, cols] of [
      [0, 8],
      [1, 16],
    ] as const) {
      const whole = createImage(cols * 512, cols * 256);
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < cols / 2; row++) {
          const tile = files.get(`tiles/${String(level)}/${String(col)}_${String(row)}.jpg`);
          if (!tile) throw new Error('A tile is missing.');
          const all = { left: 0, top: 0, width: 512, height: 512 };
          copyPixels(tile, all, whole, { left: col * 512, top: row * 512 });
        }
      }
      expect(worstPixel(whole, (-70 * Math.PI) / 180, 7).difference).toBeLessThanOrEqual(2);
    }
    const bottom = base.data.subarray(-3);
    expect(Math.abs((bottom[0] ?? 0) - LOGO_COLOUR[0])).toBeGreaterThan(100);
  });

  it('writes one level for a small room', LONG, async () => {
    const files = await render(4096);
    expect(files.size).toBe(2 + 8 * 4);
    expect(files.has('tiles/0/7_3.jpg')).toBe(true);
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
