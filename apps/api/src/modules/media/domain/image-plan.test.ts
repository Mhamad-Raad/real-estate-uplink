import { tilePath as viewerTilePath } from '@uplink/tour-viewer/tiles';
import { describe, expect, it } from 'vitest';
import { MediaRejection } from './media-errors.ts';
import {
  documentKeyOf,
  ensurePixelsAllowed,
  photoWidths,
  planPanorama,
  publicFolderOf,
  publicPrefixOf,
  tilePath,
} from './image-plan.ts';

const failureOf = (call: () => unknown) => {
  try {
    call();
  } catch (error) {
    if (error instanceof MediaRejection) return error.failure;
    throw error;
  }
  return null;
};

describe('image plans', () => {
  it('never enlarge a photo', () => {
    expect(photoWidths(4000)).toEqual([480, 960, 1600, 2400]);
    expect(photoWidths(2400)).toEqual([480, 960, 1600, 2400]);
    expect(photoWidths(1200)).toEqual([480, 960, 1200]);
    expect(photoWidths(960)).toEqual([480, 960]);
    expect(photoWidths(300)).toEqual([300]);
  });

  it('refuse images too large to open safely', () => {
    expect(
      failureOf(() => {
        ensurePixelsAllowed('photo', 12_001, 10_000);
      }),
    ).toBe('image_too_large');
    expect(
      failureOf(() => {
        ensurePixelsAllowed('photo', 4000, 3000);
      }),
    ).toBeNull();
    expect(
      failureOf(() => {
        ensurePixelsAllowed('panorama', 16_384, 8192);
      }),
    ).toBeNull();
    expect(
      failureOf(() => {
        ensurePixelsAllowed('panorama', 16_386, 8193);
      }),
    ).toBe('image_too_large');
    expect(
      failureOf(() => {
        ensurePixelsAllowed('photo', 0, 10);
      }),
    ).toBe('image_unreadable');
  });

  it('take only 2:1 panoramas at least 4096 px wide', () => {
    expect(failureOf(() => planPanorama(4096, 3000))).toBe('not_panorama');
    expect(failureOf(() => planPanorama(2048, 1024))).toBe('panorama_too_small');
    expect(failureOf(() => planPanorama(4098, 2048))).toBeNull();
  });

  it('cut every level the panorama reaches into 512 px tiles', () => {
    expect(planPanorama(4096, 2048).levels).toEqual([{ width: 4096, cols: 8, rows: 4 }]);
    expect(planPanorama(12_000, 6000).levels).toEqual([
      { width: 4096, cols: 8, rows: 4 },
      { width: 8192, cols: 16, rows: 8 },
    ]);
    expect(planPanorama(16_384, 8192).levels.at(-1)).toEqual({ width: 16_384, cols: 32, rows: 16 });
    expect(planPanorama(8192, 4096)).toMatchObject({ baseWidth: 2048, lowWidth: 4096 });
  });

  it('write tiles where the tour viewer reads them', () => {
    expect(tilePath(1, 3, 2)).toBe(viewerTilePath(1, 3, 2));
  });

  it('keep each file under its own folder, by content', () => {
    const checksum = 'a'.repeat(64);
    expect(publicFolderOf('m', checksum).startsWith(publicPrefixOf('m'))).toBe(true);
    expect(publicFolderOf('m', checksum)).toBe('public/media/m/aaaaaaaaaaaaaaaa');
    expect(documentKeyOf('m', checksum, 'pdf')).toBe(
      'private/media/m/aaaaaaaaaaaaaaaa/document.pdf',
    );
  });
});
