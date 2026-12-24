import type { RawImage } from './projection.ts';

export type NadirPatch = {
  /** Everything closer than this to straight down is covered, in degrees. */
  readonly radius: number;
  /** The patch fades into the floor over this many degrees past the radius. */
  readonly feather: number;
};

const CHANNELS = 3;
/** The floor colour is read from a ring this wide just outside the patch, in degrees. */
const SAMPLE_RING = 4;
/** The middle of the patch is a little darker, like a shadow under the camera. */
const CENTRE_SHADE = 0.85;
/**
 * The bottom face reaches 45° from straight down at the middle of its edges, so the patch and
 * its floor ring must end before that.
 */
const MAX_REACH = 45;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Degrees from straight down for each pixel of the bottom face. */
const angleFromNadir = (size: number, x: number, y: number) => {
  const half = size / 2;
  const u = (x + 0.5 - half) / half;
  const v = (y + 0.5 - half) / half;
  return (Math.atan(Math.hypot(u, v)) * 180) / Math.PI;
};

const ringColour = (face: RawImage, from: number, to: number) => {
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < face.height; y++) {
    for (let x = 0; x < face.width; x++) {
      const angle = angleFromNadir(face.width, x, y);
      if (angle < from || angle > to) continue;
      const at = (y * face.width + x) * CHANNELS;
      for (let channel = 0; channel < CHANNELS; channel++) {
        sum[channel] = (sum[channel] ?? 0) + (face.data[at + channel] ?? 0);
      }
      count += 1;
    }
  }
  if (count === 0) throw new Error('The face is too small to read the floor colour.');
  return sum.map((total) => total / count);
};

/** Throws unless the patch, its feather and the floor ring fit on the bottom face. */
export const assertNadirFits = ({ radius, feather }: NadirPatch) => {
  if (radius < 0 || feather < 0 || radius + feather + SAMPLE_RING > MAX_REACH) {
    throw new Error(
      `The nadir patch and its feather must fit in ${String(MAX_REACH - SAMPLE_RING)}°.`,
    );
  }
};

/**
 * Covers whatever sits straight below the camera (the tripod, or another studio's logo) with a
 * plain patch in the floor's own colour. Changes the bottom face in place.
 */
export const coverNadir = (down: RawImage, patch: NadirPatch) => {
  assertNadirFits(patch);
  const { radius, feather } = patch;
  if (radius === 0) return;
  const colour = ringColour(down, radius + feather, radius + feather + SAMPLE_RING);
  const maxRadius = Math.tan(toRadians(radius));
  for (let y = 0; y < down.height; y++) {
    for (let x = 0; x < down.width; x++) {
      const angle = angleFromNadir(down.width, x, y);
      if (angle >= radius + feather) continue;
      const cover = angle <= radius ? 1 : 1 - (angle - radius) / feather;
      const distance = Math.tan(toRadians(Math.min(angle, radius))) / maxRadius;
      const shade = CENTRE_SHADE + (1 - CENTRE_SHADE) * distance;
      const at = (y * down.width + x) * CHANNELS;
      for (let channel = 0; channel < CHANNELS; channel++) {
        const floor = down.data[at + channel] ?? 0;
        const patch = (colour[channel] ?? 0) * shade;
        down.data[at + channel] = Math.round(floor + (patch - floor) * cover);
      }
    }
  }
};
