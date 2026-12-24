import { createSamples } from '../src/samples/index.ts';
import { describe, expect, it } from 'vitest';
import {
  archiveAreaRequestSchema,
  areaSearchWords,
  areaWriteSchema,
  updateAreaRequestSchema,
  updateSettingsRequestSchema,
} from '../src/index.ts';

const samples = createSamples();

describe('area requests', () => {
  it('finds an area by every name and other spelling', () => {
    const words = areaSearchWords({
      name: { ckb: 'سلێمانی', ar: 'السليمانية', en: 'Slemani' },
      aliases: ['Sulaymaniyah'],
    });
    expect(words).toBe('سلێمانی السليمانية Slemani Sulaymaniyah');
    expect(areaSearchWords({ name: { ckb: 'ئاشتی' }, aliases: [] })).toBe('ئاشتی');
  });

  it('needs the version to change an area or archive it', () => {
    const [area] = samples.areas;
    if (!area) throw new Error('The samples have areas.');
    const { parentId, kind, name, aliases, centroid, mapView } = area;
    const write = { parentId, kind, name, aliases, centroid, mapView };
    expect(areaWriteSchema.safeParse(write).success).toBe(true);
    expect(updateAreaRequestSchema.safeParse({ area: write }).success).toBe(false);
    expect(archiveAreaRequestSchema.safeParse({ archived: true }).success).toBe(false);
  });

  it('refuses a map view that is not a box', () => {
    const bounds = { west: 45.6, south: 35.4, east: 45.2, north: 35.7 };
    const city = samples.areas.find(({ kind }) => kind === 'city');
    if (!city) throw new Error('The samples have cities.');
    const { parentId, kind, name, aliases, centroid } = city;
    const write = { parentId, kind, name, aliases, centroid, mapView: { zoom: 12, bounds } };
    expect(areaWriteSchema.safeParse(write).success).toBe(false);
  });
});

describe('settings requests', () => {
  const { version, contact, minSupportedVersion, usdToIqd, featureFlags, cityIds } =
    samples.settings;
  const request = { version, contact, minSupportedVersion, usdToIqd, featureFlags, cityIds };

  it('accepts the sample settings', () => {
    expect(updateSettingsRequestSchema.parse(request)).toEqual(request);
  });

  it.each([
    ['a city listed twice', { cityIds: [...cityIds, ...cityIds] }],
    ['no city', { cityIds: [] }],
    ['a rate with a fraction', { usdToIqd: 1_500.5 }],
    ['a phone not in E.164', { contact: { ...contact, phone: '0750 000 0100' } }],
    ['a platform left out', { minSupportedVersion: { ios: '1.0.0' } }],
  ])('refuses %s', (_, change) => {
    expect(updateSettingsRequestSchema.safeParse({ ...request, ...change }).success).toBe(false);
  });
});
