import { describe, expect, it } from 'vitest';
import { parsePointHex } from './ewkb.ts';

// SRID=4326;POINT(45.4329 35.5613), as PostgreSQL returns it.
const POINT_WITH_SRID = '0101000020E61000001D38674469B74640569FABADD8C74140';
// POINT(1 2) without an SRID, big-endian.
const POINT_BIG_ENDIAN = '00000000013FF00000000000004000000000000000';
// LINESTRING(0 0, 1 1)
const LINE = '0102000000020000000000000000000000000000000000000000000000000000F03F000000000000F03F';

describe('parsePointHex', () => {
  it('reads a point with an SRID', () => {
    expect(parsePointHex(POINT_WITH_SRID)).toEqual({ lng: 45.4329, lat: 35.5613 });
  });

  it('reads a big-endian point without an SRID', () => {
    expect(parsePointHex(POINT_BIG_ENDIAN)).toEqual({ lng: 1, lat: 2 });
  });

  it('refuses other shapes and cut-off values', () => {
    expect(() => parsePointHex(LINE)).toThrow('2D point');
    expect(() => parsePointHex(POINT_WITH_SRID.slice(0, -2))).toThrow('wrong length');
  });
});
