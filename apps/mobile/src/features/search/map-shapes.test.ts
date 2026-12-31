import { mapPinSchema } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { toBbox, toMapCity, toMapStart, toPricePins } from './map-shapes';
import { sampleApiForTests } from './tests/render';

const slemani = sampleAreaId('slemani');

describe('map shapes', () => {
  it('draws pins at the public point only, never the exact place of a hidden house', async () => {
    const api = sampleApiForTests();
    const pins = await api.public.listMapPins({ cityId: slemani });
    const hidden = pins.filter(({ precision }) => precision === 'approximate');
    expect(hidden.length).toBeGreaterThan(0);
    for (const pin of pins) expect(mapPinSchema.safeParse(pin).success).toBe(true);

    const drawn = toPricePins(pins);
    for (const pin of hidden) {
      const staff = await api.staff.getListing(pin.id);
      const shown = drawn.find(({ id }) => id === pin.id);
      expect(shown?.lngLat).toEqual([pin.point.lng, pin.point.lat]);
      expect(shown?.lngLat).not.toEqual([staff.location.lng, staff.location.lat]);
    }
    // Only what the map needs: no code, owner or other field rides along.
    for (const pin of drawn) {
      expect(Object.keys(pin).sort()).toEqual(['id', 'lngLat', 'precision', 'price']);
    }
  });

  it('keeps which places are only approximate, so the map draws no pin there', async () => {
    const pins = await sampleApiForTests().public.listMapPins({ cityId: slemani });
    expect(toPricePins(pins).map(({ precision }) => precision)).toEqual(
      pins.map(({ precision }) => precision),
    );
  });

  it('turns what the map shows into a box a search takes, never smaller than the map', () => {
    expect(toBbox([45.123456, 35.123456, 45.654321, 35.654321])).toEqual({
      west: 45.12345,
      south: 35.12345,
      east: 45.65433,
      north: 35.65433,
    });
    expect(toBbox([45.5, 35.5, 45.4, 35.6])).toBeUndefined();
    expect(toBbox([Number.NaN, 35.5, 45.4, 35.6])).toBeUndefined();
  });

  it('opens the map again on the box: its middle, as wide as the screen', () => {
    // The world is 512 pt wide at zoom 0, so 360° / 2^12 fills a 512 pt screen at zoom 12.
    const span = 360 / 2 ** 12;
    const start = toMapStart({ west: 45, south: 35, east: 45 + span, north: 35.1 }, 512);
    expect(start.center[0]).toBeCloseTo(45 + span / 2);
    expect(start.center[1]).toBeCloseTo(35.05);
    expect(start.zoom).toBeCloseTo(12);
  });

  it('turns the API city into the map view, longitude first', async () => {
    const api = sampleApiForTests();
    const { cities } = await api.public.getAppConfig();
    const [city] = cities;
    if (!city) throw new Error('The samples have cities.');
    const mapCity = toMapCity(city);
    expect(mapCity.center).toEqual([city.center.lng, city.center.lat]);
    expect(mapCity.bounds).toEqual([
      city.bounds.west,
      city.bounds.south,
      city.bounds.east,
      city.bounds.north,
    ]);
  });
});
