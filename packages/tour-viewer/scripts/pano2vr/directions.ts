import type { ViewDirection } from '@uplink/contracts';

const TWO_PI = 2 * Math.PI;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * A Pano2VR view (degrees) as a viewer direction (radians). Both start from the middle of the
 * front face, but Pano2VR's pan grows to the left and our yaw to the right, so the sign flips.
 * Tilt and pitch both grow upwards.
 */
export const directionFromPano2vr = ({
  pan,
  tilt,
}: {
  readonly pan: number;
  readonly tilt: number;
}): ViewDirection => ({
  yaw: (((-toRadians(pan) % TWO_PI) + TWO_PI) % TWO_PI) % TWO_PI,
  pitch: Math.min(Math.PI / 2, Math.max(-Math.PI / 2, toRadians(tilt))),
});
