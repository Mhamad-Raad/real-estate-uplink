import type { City, Point } from '@uplink/contracts';

/** PLAN §9: a city counts as near when its centre is within this distance. */
const NEAR_CITY_KM = 60;
const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** The great-circle distance between two points, in kilometres. */
export const distanceKm = (from: Point, to: Point) => {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
};

/** The nearest city we serve, or undefined when none is within reach. */
export const nearestCity = (point: Point, cities: readonly City[]): City | undefined => {
  let best: { city: City; km: number } | undefined;
  for (const city of cities) {
    const km = distanceKm(point, city.center);
    if (km <= NEAR_CITY_KM && (best === undefined || km < best.km)) best = { city, km };
  }
  return best?.city;
};
