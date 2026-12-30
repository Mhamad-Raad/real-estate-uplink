import { CITIES, CITY_IDS } from './cities';
import { SAMPLE_PINS_PER_CITY, samplePins } from './sample-pins';
import { seededRandom } from './seeded-random';

describe('seededRandom', () => {
  it('gives the same numbers for the same seed, between 0 and 1', () => {
    const draw = (seed: number) => {
      const random = seededRandom(seed);
      return Array.from({ length: 100 }, () => random());
    };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
    for (const value of draw(7)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe.each(CITY_IDS)('samplePins in %s', (cityId) => {
  const pins = samplePins(cityId);

  it(`makes ${SAMPLE_PINS_PER_CITY} pins, the same every time`, () => {
    expect(pins).toHaveLength(SAMPLE_PINS_PER_CITY);
    expect(samplePins(cityId)).toEqual(pins);
  });

  it('keeps every pin inside the city', () => {
    const [west, south, east, north] = CITIES[cityId].bounds;
    for (const { lngLat } of pins) {
      expect(lngLat[0]).toBeGreaterThanOrEqual(west);
      expect(lngLat[0]).toBeLessThanOrEqual(east);
      expect(lngLat[1]).toBeGreaterThanOrEqual(south);
      expect(lngLat[1]).toBeLessThanOrEqual(north);
    }
  });

  it('gives each pin its own id and code', () => {
    expect(new Set(pins.map(({ id }) => id)).size).toBe(pins.length);
    expect(new Set(pins.map(({ code }) => code)).size).toBe(pins.length);
    for (const { code } of pins) expect(code).toMatch(/^UPL-\d{4}$/);
  });

  it('stores prices as whole numbers in the smallest unit', () => {
    for (const { price } of pins) {
      expect(Number.isInteger(price.amount)).toBe(true);
      expect(price.amount).toBeGreaterThan(0);
    }
    const currencies = new Set(pins.map(({ price }) => price.currency));
    expect(currencies).toEqual(new Set(['USD', 'IQD']));
  });

  it('crowds pins into neighbourhoods instead of spreading them evenly', () => {
    const cells = new Set(
      pins.map(({ lngLat: [lng, lat] }) => `${Math.floor(lng * 100)},${Math.floor(lat * 100)}`),
    );
    expect(cells.size).toBeLessThan(pins.length * 0.8);
  });
});

it('gives the two cities different pins and codes', () => {
  const [first, second] = CITY_IDS.map((id) => samplePins(id));
  expect(first?.[0]?.lngLat).not.toEqual(second?.[0]?.lngLat);
  const codes = new Set([...(first ?? []), ...(second ?? [])].map(({ code }) => code));
  expect(codes.size).toBe(SAMPLE_PINS_PER_CITY * 2);
});
