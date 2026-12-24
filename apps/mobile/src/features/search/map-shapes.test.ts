import { mapPinSchema } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { toMapCity, toPricePins } from './map-shapes';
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
    for (const pin of drawn) expect(Object.keys(pin).sort()).toEqual(['id', 'lngLat', 'price']);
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
