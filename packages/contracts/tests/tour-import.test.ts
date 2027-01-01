import { describe, expect, it } from 'vitest';
import {
  MEDIA_MAX_BYTES,
  MEDIA_TYPES,
  PANO_XML_MAX_BYTES,
  ROOM_PACK_CONTENT_TYPE,
  ROOM_PACK_MAX_BYTES,
  mediaContentTypeSchema,
  staffTourSchema,
  startMediaUploadRequestSchema,
  startTourImportRequestSchema,
  startTourRoomUploadRequestSchema,
  tourFilePathSchema,
  tourWriteSchema,
} from '../src/index.ts';
import { createSamples } from '../src/samples/index.ts';

describe('tour import shapes', () => {
  it('take the text of a pano.xml up to its limit', () => {
    const accepts = (panoXml: string) =>
      startTourImportRequestSchema.safeParse({ panoXml }).success;
    expect(accepts('<tour/>')).toBe(true);
    expect(accepts('')).toBe(false);
    expect(accepts('a'.repeat(PANO_XML_MAX_BYTES + 1))).toBe(false);
  });

  it('take a room pack up to its limit, the same as any room', () => {
    const accepts = (bytes: number) =>
      startTourRoomUploadRequestSchema.safeParse({ bytes }).success;
    expect(accepts(ROOM_PACK_MAX_BYTES)).toBe(true);
    expect(accepts(ROOM_PACK_MAX_BYTES + 1)).toBe(false);
    expect(accepts(0)).toBe(false);
    expect(ROOM_PACK_MAX_BYTES).toBe(MEDIA_MAX_BYTES.panorama);
  });

  it('name only paths inside the picked folder', () => {
    const accepts = (path: string) => tourFilePathSchema.safeParse(path).success;
    expect(accepts('tiles/node1/cf_0/l_2/c_0/tile_3.jpg')).toBe(true);
    for (const path of [
      '/etc/passwd',
      '../a.jpg',
      'a/../b.jpg',
      'a//b.jpg',
      'a\\b.jpg',
      'a/',
      '',
    ]) {
      expect(accepts(path)).toBe(false);
    }
  });

  it('keep room packs out of the plain media upload', () => {
    expect(mediaContentTypeSchema.safeParse(ROOM_PACK_CONTENT_TYPE).success).toBe(true);
    const request = { kind: 'panorama', contentType: ROOM_PACK_CONTENT_TYPE, bytes: 10 };
    expect(startMediaUploadRequestSchema.safeParse(request).success).toBe(false);
    expect(MEDIA_TYPES.panorama).not.toContain(ROOM_PACK_CONTENT_TYPE);
  });
});

describe('a tour draft', () => {
  it('may hold a room no door leads to, which a save may not', () => {
    const [tour] = createSamples(new Date('2026-12-31T00:00:00Z')).tours;
    if (!tour) throw new Error('The samples have tours.');
    const draft = { ...tour, scenes: tour.scenes.map((scene) => ({ ...scene, links: [] })) };
    expect(staffTourSchema.safeParse(draft).success).toBe(true);
    const { startSceneId, scenes } = draft;
    expect(tourWriteSchema.safeParse({ startSceneId, scenes }).success).toBe(false);
  });
});
