import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';
import type { LocationPrecision, Money } from '@uplink/contracts';

/** A city as the map takes it. */
export type City = {
  readonly id: string;
  readonly center: LngLat;
  /** Shows the whole built-up area on a phone screen. */
  readonly zoom: number;
  /** The map does not pan further than this, so the city stays in reach. */
  readonly bounds: LngLatBounds;
};

/** What the map needs to draw a house: where it is, how exact that is, and what it costs. */
export type PricePin = {
  readonly id: string;
  readonly lngLat: LngLat;
  readonly precision: LocationPrecision;
  readonly price: Money;
};

/** Edges of what the map shows: west, south, east, north. */
export type MapBounds = LngLatBounds;

/** Where the map opens. */
export type MapStart = Pick<City, 'center' | 'zoom'>;
