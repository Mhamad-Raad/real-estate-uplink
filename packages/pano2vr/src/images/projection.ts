/**
 * Turns cube faces into an equirectangular panorama, and cuts flat photos out of one, on raw RGB
 * pixels. Directions use the viewer's convention: yaw 0 is the middle of the panorama and grows to
 * the right, pitch grows upwards (both in radians).
 */

import { CHANNELS, type RawImage, createImage } from './raw-image.ts';

/** A constant of this file: the test runner looks an imported one up again for every pixel. */
const PER_PIXEL: typeof CHANNELS = CHANNELS;

/** The six faces in Pano2VR's order (`cf_0` … `cf_5`), each a square of the same size. */
export type CubeFaces = readonly [
  front: RawImage,
  right: RawImage,
  back: RawImage,
  left: RawImage,
  up: RawImage,
  down: RawImage,
];

export const FACE = { front: 0, right: 1, back: 2, left: 3, up: 4, down: 5 } as const;

/** Reads one colour of the pixel nearest to (x, y), blending the four around it. */
const bilinear = (
  image: RawImage,
  x: number,
  y: number,
  wrapX: boolean,
  out: Uint8Array,
  at: number,
) => {
  const { width, height, data } = image;
  const x0 = Math.floor(x);
  const y0 = Math.min(height - 1, Math.max(0, Math.floor(y)));
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = Math.min(1, Math.max(0, y - y0));
  const column = (c: number) =>
    wrapX ? ((c % width) + width) % width : Math.min(width - 1, Math.max(0, c));
  const a = column(x0);
  const b = column(x0 + 1);
  for (let channel = 0; channel < PER_PIXEL; channel++) {
    const p00 = data[(y0 * width + a) * PER_PIXEL + channel] ?? 0;
    const p10 = data[(y0 * width + b) * PER_PIXEL + channel] ?? 0;
    const p01 = data[(y1 * width + a) * PER_PIXEL + channel] ?? 0;
    const p11 = data[(y1 * width + b) * PER_PIXEL + channel] ?? 0;
    const top = p00 + (p10 - p00) * fx;
    const bottom = p01 + (p11 - p01) * fx;
    out[at + channel] = Math.round(top + (bottom - top) * fy);
  }
};

/**
 * The face a direction lands on and where, from -1 to 1 across it. x points right, y up and z
 * forward. Side faces are upright; the top face meets the front along its bottom edge and the
 * bottom face along its top edge, as Pano2VR and ffmpeg lay them out.
 */
export const faceAt = (x: number, y: number, z: number) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (az >= ax && az >= ay) {
    return z > 0
      ? { face: FACE.front, u: x / az, v: -y / az }
      : { face: FACE.back, u: -x / az, v: -y / az };
  }
  if (ax >= ay) {
    return x > 0
      ? { face: FACE.right, u: -z / ax, v: -y / ax }
      : { face: FACE.left, u: z / ax, v: -y / ax };
  }
  return y > 0
    ? { face: FACE.up, u: x / ay, v: z / ay }
    : { face: FACE.down, u: x / ay, v: -z / ay };
};

/** The unit direction of a yaw and pitch. */
export const directionOf = (yaw: number, pitch: number) => ({
  x: Math.cos(pitch) * Math.sin(yaw),
  y: Math.sin(pitch),
  z: Math.cos(pitch) * Math.cos(yaw),
});

/**
 * `rows` rows, from row `top`, of the panorama the six faces make when it is `width` wide and half
 * as high. A strip is the same pixels as that part of the whole.
 */
export const stitchRows = (
  faces: CubeFaces,
  width: number,
  top: number,
  rows: number,
): RawImage => {
  const height = width / 2;
  const out = createImage(width, rows);
  const size = faces[0].width;
  const sinYaw = Float64Array.from({ length: width }, (_, i) =>
    Math.sin(((i + 0.5) / width) * 2 * Math.PI - Math.PI),
  );
  const cosYaw = Float64Array.from({ length: width }, (_, i) =>
    Math.cos(((i + 0.5) / width) * 2 * Math.PI - Math.PI),
  );
  for (let row = 0; row < rows; row++) {
    const pitch = Math.PI / 2 - ((top + row + 0.5) / height) * Math.PI;
    const y = Math.sin(pitch);
    const flat = Math.cos(pitch);
    for (let col = 0; col < width; col++) {
      const { face, u, v } = faceAt(flat * (sinYaw[col] ?? 0), y, flat * (cosYaw[col] ?? 0));
      const source = faces[face];
      bilinear(
        source,
        ((u + 1) / 2) * size - 0.5,
        ((v + 1) / 2) * size - 0.5,
        false,
        out.data,
        (row * width + col) * PER_PIXEL,
      );
    }
  }
  return out;
};

export type FlatView = {
  readonly yaw: number;
  readonly pitch: number;
  /** How wide the photo sees, in radians. */
  readonly fov: number;
  readonly width: number;
  readonly height: number;
};

/** A normal (rectilinear) photo of what a camera at the centre sees in `view`. */
export const equirectToFlat = (panorama: RawImage, view: FlatView): RawImage => {
  const { yaw, pitch, fov, width, height } = view;
  const out = createImage(width, height);
  const forward = directionOf(yaw, pitch);
  const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
  const up = {
    x: -Math.sin(pitch) * Math.sin(yaw),
    y: Math.cos(pitch),
    z: -Math.sin(pitch) * Math.cos(yaw),
  };
  const halfWidth = Math.tan(fov / 2);
  const halfHeight = (halfWidth * height) / width;
  for (let row = 0; row < height; row++) {
    const sy = (1 - (2 * (row + 0.5)) / height) * halfHeight;
    for (let col = 0; col < width; col++) {
      const sx = ((2 * (col + 0.5)) / width - 1) * halfWidth;
      const x = forward.x + sx * right.x + sy * up.x;
      const y = forward.y + sx * right.y + sy * up.y;
      const z = forward.z + sx * right.z + sy * up.z;
      const lon = Math.atan2(x, z);
      const lat = Math.atan2(y, Math.hypot(x, z));
      bilinear(
        panorama,
        ((lon + Math.PI) / (2 * Math.PI)) * panorama.width - 0.5,
        ((Math.PI / 2 - lat) / Math.PI) * panorama.height - 0.5,
        true,
        out.data,
        (row * width + col) * PER_PIXEL,
      );
    }
  }
  return out;
};
