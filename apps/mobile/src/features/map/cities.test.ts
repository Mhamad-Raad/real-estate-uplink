import { CITIES, CITY_IDS } from './cities';

describe.each(CITY_IDS)('%s', (id) => {
  const { center, bounds, zoom } = CITIES[id];
  const [west, south, east, north] = bounds;

  it('has its own id', () => {
    expect(CITIES[id].id).toBe(id);
  });

  it('has its centre inside its bounds, in Iraqi Kurdistan', () => {
    const [lng, lat] = center;
    expect(lng).toBeGreaterThan(west);
    expect(lng).toBeLessThan(east);
    expect(lat).toBeGreaterThan(south);
    expect(lat).toBeLessThan(north);
    expect(lng).toBeGreaterThan(42);
    expect(lng).toBeLessThan(47);
    expect(lat).toBeGreaterThan(34);
    expect(lat).toBeLessThan(38);
  });

  it('opens at a zoom that shows the city', () => {
    expect(zoom).toBeGreaterThanOrEqual(10);
    expect(zoom).toBeLessThanOrEqual(13);
  });
});
