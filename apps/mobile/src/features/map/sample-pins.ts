import type { LngLat } from '@maplibre/maplibre-react-native';
import type { Money, PropertyType } from '@uplink/contracts';
import { CITIES, CITY_IDS, type CityId } from './cities';
import { between, gaussian, seededRandom, seedFrom, type Random } from './seeded-random';

export const SAMPLE_PINS_PER_CITY = 500;

/** What the map needs to draw a pin: where it is and what it costs. */
export type PricePin = {
  readonly id: string;
  readonly lngLat: LngLat;
  readonly price: Money;
};

/** A made-up pin for the spike, with what its card shows. */
export type MapPin = PricePin & {
  readonly code: string;
  readonly type: PropertyType;
  readonly bedrooms: number;
};

const NEIGHBOURHOODS = 7;
/** Degrees. About 6 km around the centre for neighbourhoods, 1.3 km around each of them. */
const NEIGHBOURHOOD_REACH = 0.055;
const HOUSE_SPREAD = 0.012;
const SCATTERED_SHARE = 0.2;
const SCATTERED_REACH = 0.08;

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const samplePrice = (random: Random): Money =>
  random() < 0.75
    ? { amount: roundTo(between(random, 45_000, 650_000), 1_000) * 100, currency: 'USD' }
    : { amount: roundTo(between(random, 60_000_000, 900_000_000), 5_000_000), currency: 'IQD' };

const sampleType = (random: Random): PropertyType => {
  const draw = random();
  if (draw < 0.65) return 'house';
  return draw < 0.95 ? 'apartment' : 'farm';
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const samplePlace = (random: Random, cityId: CityId, neighbourhoods: readonly LngLat[]): LngLat => {
  const { center, bounds } = CITIES[cityId];
  const [west, south, east, north] = bounds;
  const isScattered = random() < SCATTERED_SHARE;
  const [baseLng, baseLat] = isScattered
    ? center
    : (neighbourhoods[Math.floor(random() * neighbourhoods.length)] ?? center);
  const spread = isScattered ? SCATTERED_REACH / 2 : HOUSE_SPREAD;
  return [
    clamp(baseLng + gaussian(random) * spread, west, east),
    clamp(baseLat + gaussian(random) * spread, south, north),
  ];
};

/** Made-up houses spread like a real city: dense neighbourhoods and some on the edges. */
export const samplePins = (cityId: CityId, count = SAMPLE_PINS_PER_CITY): readonly MapPin[] => {
  const random = seededRandom(seedFrom(cityId));
  const [lng, lat] = CITIES[cityId].center;
  const neighbourhoods = Array.from({ length: NEIGHBOURHOODS }, (): LngLat => [
    lng + between(random, -NEIGHBOURHOOD_REACH, NEIGHBOURHOOD_REACH),
    lat + between(random, -NEIGHBOURHOOD_REACH, NEIGHBOURHOOD_REACH),
  ]);
  const firstCode = CITY_IDS.indexOf(cityId) * count + 1;
  return Array.from({ length: count }, (_, index) => ({
    id: `${cityId}-${index}`,
    code: `UPL-${String(firstCode + index).padStart(4, '0')}`,
    lngLat: samplePlace(random, cityId, neighbourhoods),
    price: samplePrice(random),
    type: sampleType(random),
    bedrooms: 1 + Math.floor(random() * 6),
  }));
};
