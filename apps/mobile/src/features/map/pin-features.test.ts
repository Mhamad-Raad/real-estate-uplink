import { LOCALES } from '@uplink/i18n';
import { mapLabel, pinFeatures } from './pin-features';
import type { MapPin } from './sample-pins';

const pins: MapPin[] = [
  {
    id: 'slemani-0',
    code: 'UPL-0001',
    lngLat: [45.43, 35.56],
    price: { amount: 12_000_000, currency: 'USD' },
    type: 'house',
    bedrooms: 3,
  },
  {
    id: 'slemani-1',
    code: 'UPL-0002',
    lngLat: [45.44, 35.57],
    price: { amount: 150_000_000, currency: 'IQD' },
    type: 'apartment',
    bedrooms: 2,
  },
];

describe('pinFeatures', () => {
  it('puts each pin at its place with its id', () => {
    const { features } = pinFeatures(pins, 'en');
    expect(features.map(({ geometry }) => geometry.coordinates)).toEqual([
      [45.43, 35.56],
      [45.44, 35.57],
    ]);
    expect(features.map(({ properties }) => properties.id)).toEqual(['slemani-0', 'slemani-1']);
  });

  it('labels prices short, in the language, without direction marks', () => {
    expect(pinFeatures(pins, 'en').features.map(({ properties }) => properties.label)).toEqual([
      '$120k',
      '150M IQD',
    ]);
    expect(pinFeatures(pins, 'ckb').features[1]?.properties.label).toBe('150M دینار');
    for (const locale of LOCALES) {
      for (const { properties } of pinFeatures(pins, locale).features) {
        expect(properties.label).not.toMatch(/[\u2066-\u2069]/);
      }
    }
  });
});

it('mapLabel leaves plain text alone', () => {
  expect(mapLabel('UPL-0001')).toBe('UPL-0001');
});
