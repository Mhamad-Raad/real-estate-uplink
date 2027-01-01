import { describe, expect, it } from 'vitest';
import { type CubeFaces, equirectToFlat, faceAt, stitchRows } from '../../src/images/projection.ts';
import { type RawImage, createImage } from '../../src/images/raw-image.ts';

const COLOURS = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [255, 255, 0],
  [0, 255, 255],
  [255, 0, 255],
] as const;

const solid = (size: number, colour: readonly number[]): RawImage => {
  const image = createImage(size, size);
  for (let i = 0; i < size * size; i++) image.data.set(colour, i * 3);
  return image;
};

const cube: CubeFaces = [
  solid(8, COLOURS[0]),
  solid(8, COLOURS[1]),
  solid(8, COLOURS[2]),
  solid(8, COLOURS[3]),
  solid(8, COLOURS[4]),
  solid(8, COLOURS[5]),
];

const pixel = (image: RawImage, x: number, y: number) => {
  const at = (Math.floor(y) * image.width + Math.floor(x)) * 3;
  return [...image.data.subarray(at, at + 3)];
};

describe('faceAt', () => {
  it('puts the six axes on the six faces, in the middle of each', () => {
    expect(faceAt(0, 0, 1)).toEqual({ face: 0, u: 0, v: -0 });
    expect(faceAt(1, 0, 0).face).toBe(1);
    expect(faceAt(0, 0, -1).face).toBe(2);
    expect(faceAt(-1, 0, 0).face).toBe(3);
    expect(faceAt(0, 1, 0).face).toBe(4);
    expect(faceAt(0, -1, 0).face).toBe(5);
  });

  it('joins the top face to the front along its bottom edge, and the bottom face along its top', () => {
    expect(faceAt(0, 1, 0.99).v).toBeCloseTo(0.99);
    expect(faceAt(0, -1, 0.99).v).toBeCloseTo(-0.99);
  });
});

describe('stitchRows', () => {
  const panorama = stitchRows(cube, 64, 0, 32);

  it('is twice as wide as high', () => {
    expect([panorama.width, panorama.height]).toEqual([64, 32]);
  });

  it('has the front in the middle, the right face to the right and the back at the edges', () => {
    expect(pixel(panorama, 32, 16)).toEqual(COLOURS[0]);
    expect(pixel(panorama, 48, 16)).toEqual(COLOURS[1]);
    expect(pixel(panorama, 1, 16)).toEqual(COLOURS[2]);
    expect(pixel(panorama, 16, 16)).toEqual(COLOURS[3]);
  });

  it('has the top face along the top row and the bottom face along the bottom row', () => {
    expect(pixel(panorama, 10, 0)).toEqual(COLOURS[4]);
    expect(pixel(panorama, 10, 31)).toEqual(COLOURS[5]);
  });
});

describe('equirectToFlat', () => {
  const panorama = stitchRows(cube, 256, 0, 128);
  const view = { pitch: 0, fov: Math.PI / 3, width: 30, height: 20 };

  it('looks at the front with yaw 0 and turns right as yaw grows', () => {
    expect(pixel(equirectToFlat(panorama, { ...view, yaw: 0 }), 15, 10)).toEqual(COLOURS[0]);
    expect(pixel(equirectToFlat(panorama, { ...view, yaw: Math.PI / 2 }), 15, 10)).toEqual(
      COLOURS[1],
    );
  });

  it('looks up with a positive pitch', () => {
    const up = equirectToFlat(panorama, { ...view, yaw: 0, pitch: Math.PI / 2 - 0.01 });
    expect(pixel(up, 15, 10)).toEqual(COLOURS[4]);
  });

  it('makes a photo of the size asked for', () => {
    const photo = equirectToFlat(panorama, { ...view, yaw: 1 });
    expect([photo.width, photo.height, photo.data.length]).toEqual([30, 20, 30 * 20 * 3]);
  });
});
