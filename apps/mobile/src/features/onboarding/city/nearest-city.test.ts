import { createSamples } from '@uplink/contracts/samples';
import { distanceKm, nearestCity } from './nearest-city';

const cities = createSamples().appConfig.cities;
const [slemani, erbil] = cities;

it('measures the road-free distance between the two cities', () => {
  if (!slemani || !erbil) throw new Error('The samples have two cities.');
  const km = distanceKm(slemani.center, erbil.center);
  expect(km).toBeGreaterThan(120);
  expect(km).toBeLessThan(160);
});

it('picks the city the phone is in', () => {
  expect(nearestCity({ lat: 35.56, lng: 45.44 }, cities)?.id).toBe(slemani?.id);
  expect(nearestCity({ lat: 36.2, lng: 44.0 }, cities)?.id).toBe(erbil?.id);
});

it('picks a city up to 60 km away, such as from Koya to Erbil', () => {
  expect(nearestCity({ lat: 36.08, lng: 44.63 }, cities)?.id).toBe(erbil?.id);
});

it('picks nothing when every city is farther than 60 km', () => {
  // Duhok and Baghdad.
  expect(nearestCity({ lat: 36.87, lng: 42.99 }, cities)).toBeUndefined();
  expect(nearestCity({ lat: 33.31, lng: 44.36 }, cities)).toBeUndefined();
});

it('picks nothing from an empty list', () => {
  expect(nearestCity({ lat: 35.56, lng: 45.44 }, [])).toBeUndefined();
});
