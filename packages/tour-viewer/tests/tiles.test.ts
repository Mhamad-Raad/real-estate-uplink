import { describe, expect, it } from 'vitest';
import { LOW_MEMORY_MAX_WIDTH, tilePath, tileUrl, usableLevels } from '../src/index.ts';

const levels = [
  { width: 2048, cols: 4, rows: 2 },
  { width: 4096, cols: 8, rows: 4 },
  { width: 8192, cols: 16, rows: 8 },
];
const tiles = {
  baseUrl: 'https://m.example.com/a/base.jpg',
  tilesUrl: 'https://m.example.com/a/tiles',
  levels,
};

describe('tileUrl', () => {
  it('builds level/col_row.jpg under the tiles folder', () => {
    expect(tileUrl(tiles, 1, 15, 7)).toBe('https://m.example.com/a/tiles/1/15_7.jpg');
  });

  it('works with or without a slash at the end of the folder', () => {
    const withSlash = { ...tiles, tilesUrl: 'https://m.example.com/a/tiles/' };
    expect(tileUrl(withSlash, 0, 0, 0)).toBe(tileUrl(tiles, 0, 0, 0));
  });

  // A query or hash on the folder would be lost here, so the tour contract rejects such folders.
  it('names each tile level/col_row.jpg', () => {
    expect(tilePath(0, 3, 2)).toBe('0/3_2.jpg');
  });
});

describe('usableLevels', () => {
  it('uses every level normally', () => {
    expect(usableLevels(levels, false)).toEqual(levels);
  });

  it(`stops at ${LOW_MEMORY_MAX_WIDTH} px wide on low memory`, () => {
    expect(usableLevels(levels, true).map(({ width }) => width)).toEqual([2048, 4096]);
  });

  it('keeps the smallest level even when it is larger than the cap', () => {
    const large = [{ width: 8192, cols: 16, rows: 8 }];
    expect(usableLevels(large, true)).toEqual(large);
  });

  it('returns nothing for no levels', () => {
    expect(usableLevels([], true)).toEqual([]);
  });
});
