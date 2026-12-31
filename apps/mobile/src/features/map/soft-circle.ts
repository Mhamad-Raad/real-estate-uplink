import type { LngLat } from '@maplibre/maplibre-react-native';
import { APPROXIMATE_RADIUS_M } from '@uplink/contracts';

const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
/** The whole world is one tile this wide at zoom 0, and doubles with every zoom. */
const TILE_SIZE = 512;

/**
 * From this zoom on the circle covers the real 300 m or so. Farther out it keeps this size (about
 * 19 pt) and does not shrink to a dot, which would look like an exact place and be hard to tap.
 */
export const TRUE_SIZE_ZOOM = 12;

/** How wide the circle is drawn at this zoom, in points. */
export const softCircleWidth = (radius: number, zoom: number) =>
  2 * radius * 2 ** Math.max(zoom - TRUE_SIZE_ZOOM, 0);

/** The radius in points, at `TRUE_SIZE_ZOOM`, of the circle a hidden place is somewhere in. */
export const softCircleRadius = ([, lat]: LngLat) => {
  const metresAcross = EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180);
  return (APPROXIMATE_RADIUS_M * TILE_SIZE * 2 ** TRUE_SIZE_ZOOM) / metresAcross;
};
