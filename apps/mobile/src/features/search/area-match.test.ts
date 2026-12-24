import type { Area } from '@uplink/contracts';
import { matchAreas } from './area-match';

const area = (id: string, ckb: string, en: string): Area => ({
  id,
  parentId: 'city',
  kind: 'neighborhood',
  name: { ckb, en },
  centroid: null,
});

const AREAS = [
  area('a', 'بەختیاری', 'Bakhtiari'),
  area('b', 'سەرچنار', 'Sarchnar'),
  { ...area('c', 'سلێمانی', 'Slemani'), kind: 'city' as const },
];

describe('matchAreas', () => {
  it('finds a neighbourhood in any language and keyboard, never the city itself', () => {
    expect(matchAreas(AREAS, 'بهختياري').map(({ id }) => id)).toEqual(['a']);
    expect(matchAreas(AREAS, 'sarch').map(({ id }) => id)).toEqual(['b']);
    expect(matchAreas(AREAS, '').map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('puts picked areas first', () => {
    expect(matchAreas(AREAS, '', ['b']).map(({ id }) => id)).toEqual(['b', 'a']);
  });
});
