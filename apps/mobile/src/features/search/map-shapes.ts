import type { City as ApiCity, MapPin } from '@uplink/contracts';
import type { City, PricePin } from '@/features/map';

/**
 * Pins from the public pin shape only. Its point is already the public one: snapped to a grid
 * when the house hides its exact place, so the map can never show more than the API allows.
 */
export const toPricePins = (pins: readonly MapPin[]): PricePin[] =>
  pins.map(({ id, point, price }) => ({ id, lngLat: [point.lng, point.lat], price }));

/** The city as the map takes it: centre and pan limits in longitude, latitude order. */
export const toMapCity = ({ id, center, zoom, bounds }: ApiCity): City => ({
  id,
  center: [center.lng, center.lat],
  zoom,
  bounds: [bounds.west, bounds.south, bounds.east, bounds.north],
});
