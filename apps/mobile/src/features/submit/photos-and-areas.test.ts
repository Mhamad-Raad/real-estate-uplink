import type { Area } from '@uplink/contracts';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { matchingAreas } from './area-search';
import { addPhotos, PHOTO_LIMIT, pickPhotos } from './photos';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const pickerMock = jest.mocked(launchImageLibraryAsync);
const photo = (n: number) => ({ uri: `file:///photo-${n}.jpg`, width: 800, height: 600 });

describe('addPhotos', () => {
  it('adds new photos once each', () => {
    expect(addPhotos([photo(1)], [photo(1), photo(2)])).toEqual({
      photos: [photo(1), photo(2)],
      isTrimmed: false,
    });
  });

  it('keeps the first ten and says when some were left out', () => {
    const many = Array.from({ length: PHOTO_LIMIT + 2 }, (_, n) => photo(n));
    const result = addPhotos([], many);
    expect(result.photos).toHaveLength(PHOTO_LIMIT);
    expect(result.isTrimmed).toBe(true);
  });
});

describe('pickPhotos', () => {
  it('asks the picker for images only, within the room left', async () => {
    pickerMock.mockResolvedValueOnce({
      canceled: false,
      assets: [
        { ...photo(1), type: 'image' },
        { ...photo(2), type: 'video' },
      ],
    });
    await expect(pickPhotos(3)).resolves.toEqual([photo(1)]);
    expect(pickerMock).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], selectionLimit: 3 }),
    );
  });

  it('is null when the owner closes the picker', async () => {
    pickerMock.mockResolvedValueOnce({ canceled: true, assets: null });
    await expect(pickPhotos(1)).resolves.toBeNull();
  });
});

const area = (id: string, kind: Area['kind'], name: Area['name']): Area => ({
  id,
  parentId: null,
  kind,
  name,
  centroid: null,
});

const areas = [
  area('a', 'neighborhood', { ckb: 'سەرچنار', ar: 'سرچنار', en: 'Sarchnar' }),
  area('b', 'city', { ckb: 'سلێمانی', ar: 'السليمانية', en: 'Slemani' }),
  area('c', 'neighborhood', { ckb: 'بەختیاری', ar: 'بختياري', en: 'Bakhtiari' }),
];

describe('matchingAreas', () => {
  it('lists the city first when nothing is typed', () => {
    expect(matchingAreas(areas, ' ').map(({ id }) => id)).toEqual(['b', 'a', 'c']);
  });

  it('finds an area in any language and across letter variants', () => {
    expect(matchingAreas(areas, 'SARCH').map(({ id }) => id)).toEqual(['a']);
    // Arabic keyboard letters for a Kurdish name: ي for ی.
    expect(matchingAreas(areas, 'بختياري').map(({ id }) => id)).toEqual(['c']);
    expect(matchingAreas(areas, 'بەختیاری').map(({ id }) => id)).toEqual(['c']);
    expect(matchingAreas(areas, 'zzz')).toEqual([]);
  });
});
