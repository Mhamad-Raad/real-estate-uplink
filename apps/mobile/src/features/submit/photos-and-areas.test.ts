import type { Area } from '@uplink/contracts';
import { File } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { matchingAreas } from './area-search';
import { addPhotos, discardPhotoFiles, PHOTO_LIMIT, pickPhotos } from './photos';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
const mockFiles = new Map<string, { exists: boolean; delete: jest.Mock }>();
jest.mock('expo-file-system', () => ({
  File: jest.fn((uri: string) => mockFiles.get(uri)),
  Paths: { cache: { uri: 'file:///cache' } },
}));

const pickerMock = jest.mocked(launchImageLibraryAsync);
const photo = (n: number, assetId: string | null = null) => ({
  uri: `file:///cache/ImagePicker/${String(n)}.jpg`,
  assetId,
  width: 800,
  height: 600,
});

describe('addPhotos', () => {
  it('adds new photos once each, by library id when there is one', () => {
    const result = addPhotos([photo(1, 'a')], [photo(2, 'a'), photo(3, 'b'), photo(3)]);
    expect(result.photos).toEqual([photo(1, 'a'), photo(3, 'b'), photo(3)]);
    expect(result.dropped).toEqual([photo(2, 'a')]);
    expect(result.isTrimmed).toBe(false);
  });

  it('keeps the first ten and says when some were left out', () => {
    const many = Array.from({ length: PHOTO_LIMIT + 2 }, (_, n) => photo(n));
    const result = addPhotos([], many);
    expect(result.photos).toHaveLength(PHOTO_LIMIT);
    expect(result.dropped).toHaveLength(2);
    expect(result.isTrimmed).toBe(true);
  });
});

describe('discardPhotoFiles', () => {
  it('deletes the cached copies that are still there', () => {
    const there = { exists: true, delete: jest.fn() };
    const gone = { exists: false, delete: jest.fn() };
    const stuck = {
      exists: true,
      delete: jest.fn(() => {
        throw new Error('busy');
      }),
    };
    mockFiles.set(photo(1).uri, there).set(photo(2).uri, gone).set(photo(3).uri, stuck);
    expect(() => {
      discardPhotoFiles([photo(1), photo(2), photo(3)]);
    }).not.toThrow();
    expect(File).toHaveBeenCalledTimes(3);
    expect(there.delete).toHaveBeenCalled();
    expect(gone.delete).not.toHaveBeenCalled();
  });

  it('never touches a gallery item or a file outside the cache', () => {
    jest.mocked(File).mockClear();
    const elsewhere = [
      { ...photo(1), uri: 'content://media/external/images/media/42' },
      { ...photo(2), uri: 'file:///data/user/photo.jpg' },
      { ...photo(3), uri: 'file:///cache/../documents/photo.jpg' },
    ];
    discardPhotoFiles(elsewhere);
    expect(File).not.toHaveBeenCalled();
  });
});

describe('pickPhotos', () => {
  it('asks the picker for images only, within the room left', async () => {
    pickerMock.mockResolvedValueOnce({
      canceled: false,
      assets: [
        { ...photo(1), assetId: 'lib-1', type: 'image' },
        { ...photo(2), type: 'video' },
        { ...photo(3), type: null },
      ],
    });
    await expect(pickPhotos(3)).resolves.toEqual([photo(1, 'lib-1')]);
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
