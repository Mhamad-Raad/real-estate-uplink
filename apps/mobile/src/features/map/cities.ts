import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';

export const CITY_IDS = ['slemani', 'erbil'] as const;
export type CityId = (typeof CITY_IDS)[number];

export type City = {
  readonly id: string;
  readonly center: LngLat;
  /** Shows the whole built-up area on a phone screen. */
  readonly zoom: number;
  /** The map does not pan further than this, so the city stays in reach. */
  readonly bounds: LngLatBounds;
};

/** Until the API sends the city list (`GET /v1/public/app-config`), the two cities live here. */
export const CITIES: Readonly<Record<CityId, City>> = {
  slemani: {
    id: 'slemani',
    center: [45.4329, 35.5613],
    zoom: 12,
    bounds: [45.25, 35.42, 45.62, 35.7],
  },
  erbil: {
    id: 'erbil',
    center: [44.0092, 36.1911],
    zoom: 11.6,
    bounds: [43.8, 36.04, 44.22, 36.34],
  },
};
