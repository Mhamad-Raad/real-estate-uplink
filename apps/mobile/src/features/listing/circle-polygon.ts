import type { Point } from '@uplink/contracts';

const EARTH_RADIUS_M = 6_371_008.8;
const STEPS = 64;

/**
 * A circle of `radiusM` metres around a point, as a GeoJSON ring. The map draws it in metres, so
 * it keeps its true size at every zoom, unlike a circle measured in pixels.
 */
export const circlePolygon = ({ lat, lng }: Point, radiusM: number): GeoJSON.Polygon => {
  const angular = radiusM / EARTH_RADIUS_M;
  const latRad = (lat * Math.PI) / 180;
  const ring = Array.from({ length: STEPS + 1 }, (_, step) => {
    const bearing = (2 * Math.PI * (step % STEPS)) / STEPS;
    const dLat = angular * Math.cos(bearing);
    const dLng = (angular * Math.sin(bearing)) / Math.cos(latRad);
    return [lng + (dLng * 180) / Math.PI, lat + (dLat * 180) / Math.PI];
  });
  return { type: 'Polygon', coordinates: [ring] };
};
