import { type Bbox, bboxSchema, type City as ApiCity, type MapPin } from '@uplink/contracts';
import type { City, MapBounds, MapStart, PricePin } from '@/features/map';

/**
 * Pins from the public pin shape only. Its point is already the public one: snapped to a grid
 * when the house hides its exact place, so the map can never show more than the API allows.
 */
export const toPricePins = (pins: readonly MapPin[]): PricePin[] =>
  pins.map(({ id, point, precision, price }) => ({
    id,
    lngLat: [point.lng, point.lat],
    precision,
    price,
  }));

/**
 * The houses the map draws on top of this one, with itself: flats at one address, or hidden houses
 * whose public point is the same. Only the card can tell them apart.
 */
export const atSamePoint = (pins: readonly MapPin[], { point }: MapPin) =>
  pins.filter((other) => other.point.lat === point.lat && other.point.lng === point.lng);

/** The city as the map takes it: centre and pan limits in longitude, latitude order. */
export const toMapCity = ({ id, center, zoom, bounds }: ApiCity): City => ({
  id,
  center: [center.lng, center.lat],
  zoom,
  bounds: [bounds.west, bounds.south, bounds.east, bounds.north],
});

/** About a metre, so a search has a short address and the same view is the same search. */
const PLACES = 1e5;
const down = (degrees: number) => Math.floor(degrees * PLACES) / PLACES;
const up = (degrees: number) => Math.ceil(degrees * PLACES) / PLACES;

/** What the map shows, as the box a search takes; undefined when the map gave no usable box. */
export const toBbox = ([west, south, east, north]: MapBounds): Bbox | undefined =>
  bboxSchema.safeParse({ west: down(west), south: down(south), east: up(east), north: up(north) })
    .data;

/** The whole world is one tile this wide at zoom 0, and doubles with every zoom. */
const TILE_SIZE = 512;

/** Where a map this wide opens to show the box again. */
export const toMapStart = ({ west, south, east, north }: Bbox, width: number): MapStart => ({
  center: [(west + east) / 2, (south + north) / 2],
  zoom: Math.log2((width * 360) / (TILE_SIZE * (east - west))),
});
