import { circlePolygon } from './circle-polygon';

const METRES_PER_DEGREE_LAT = 111_195;

describe('circlePolygon', () => {
  const centre = { lat: 35.5613, lng: 45.4329 };
  const ring = circlePolygon(centre, 300).coordinates[0] ?? [];

  it('closes the ring', () => {
    expect(ring.length).toBe(65);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it('keeps every point about 300 m from the centre', () => {
    for (const [lng = 0, lat = 0] of ring) {
      const north = (lat - centre.lat) * METRES_PER_DEGREE_LAT;
      const east =
        (lng - centre.lng) * METRES_PER_DEGREE_LAT * Math.cos((centre.lat * Math.PI) / 180);
      expect(Math.hypot(north, east)).toBeGreaterThan(297);
      expect(Math.hypot(north, east)).toBeLessThan(303);
    }
  });
});
