import type { City } from '../map';

export const CITY_IDS = ['slemani', 'erbil'] as const;
export type CityId = (typeof CITY_IDS)[number];

/** The spike's own two cities. The app's come from the API, in the app config. */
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
