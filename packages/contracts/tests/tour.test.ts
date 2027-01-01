import { describe, expect, it } from 'vitest';
import {
  mediaOrigin,
  tileLevelSchema,
  tourDraftProblems,
  tourGraphProblems,
  tourSchema,
  unreachableSceneIds,
} from '../src/index.ts';
import { sampleTour, scene } from './sample-tour.ts';

describe('tourSchema', () => {
  it('accepts a tour where every room can be reached', () => {
    expect(tourSchema.safeParse(sampleTour()).success).toBe(true);
  });

  it('rejects a tour with no scenes', () => {
    expect(tourSchema.safeParse({ startSceneId: 'hall', scenes: [] }).success).toBe(false);
  });

  it('rejects media that is not on the web', () => {
    const tour = sampleTour();
    const [first] = tour.scenes;
    if (!first) throw new Error('The sample has scenes.');
    first.tiles = { ...first.tiles, baseUrl: 'javascript:alert(1)' };
    expect(tourSchema.safeParse(tour).success).toBe(false);
  });

  const withTiles = (change: Partial<{ baseUrl: string; tilesUrl: string }>) => {
    const tour = sampleTour();
    const [first] = tour.scenes;
    if (!first) throw new Error('The sample has scenes.');
    first.tiles = { ...first.tiles, ...change };
    return tour;
  };

  it.each([
    'http://127.0.0.1:8790/hall/base.jpg',
    'http://localhost:8790/hall/base.jpg',
    'http://10.0.2.2:8790/hall/base.jpg',
    'http://192.168.1.20:8790/hall/base.jpg',
    'https://media.example.com/hall/base.jpg?v=2',
  ])('accepts media at %s', (baseUrl) => {
    expect(tourSchema.safeParse(withTiles({ baseUrl })).success).toBe(true);
  });

  it.each([
    'http://media.example.com/hall/base.jpg',
    'http://8.8.8.8:8790/hall/base.jpg',
    'https://user:secret@media.example.com/hall/base.jpg',
    'https://user@media.example.com/hall/base.jpg',
    'http://user@127.0.0.1:8790/hall/base.jpg',
    'https://media.example.com/hall/"base".jpg',
    'https://media.example.com/hall/ base.jpg',
    `https://media.example.com/${'a'.repeat(512)}`,
  ])('rejects media at %s', (baseUrl) => {
    expect(tourSchema.safeParse(withTiles({ baseUrl })).success).toBe(false);
  });

  it.each([
    'https://media.example.com/hall/tiles?v=2',
    'https://media.example.com/hall/tiles?',
    'https://media.example.com/hall/tiles#top',
  ])('rejects a tiles folder with a query or hash: %s', (tilesUrl) => {
    expect(tourSchema.safeParse(withTiles({ tilesUrl })).success).toBe(false);
  });

  it('rejects ids that could break a URL or a page', () => {
    const tour = { startSceneId: 'hall', scenes: [scene('<b>hall</b>', [])] };
    expect(tourSchema.safeParse(tour).success).toBe(false);
  });

  it('rejects names that are empty or very long', () => {
    for (const name of ['   ', 'x'.repeat(81), 'Hall\u0000', 'Hall\ud800']) {
      const tour = { startSceneId: 'hall', scenes: [{ ...scene('hall', []), name }] };
      expect(tourSchema.safeParse(tour).success, name).toBe(false);
    }
  });

  it('rejects directions outside the sphere', () => {
    const outside = { ...scene('hall', []), initialView: { yaw: 7, pitch: 0 } };
    expect(tourSchema.safeParse({ startSceneId: 'hall', scenes: [outside] }).success).toBe(false);
  });

  it('rejects levels that are not from small to large', () => {
    const tour = sampleTour();
    const [first] = tour.scenes;
    if (!first) throw new Error('The sample has scenes.');
    first.tiles = { ...first.tiles, levels: [...first.tiles.levels].reverse() };
    expect(tourSchema.safeParse(tour).success).toBe(false);
  });
});

describe('tileLevelSchema', () => {
  it('accepts 8192 wide in 16 × 8 tiles of 512 px', () => {
    expect(tileLevelSchema.safeParse({ width: 8192, cols: 16, rows: 8 }).success).toBe(true);
  });

  it.each([
    { width: 8192, cols: 12, rows: 8 },
    { width: 8100, cols: 16, rows: 8 },
    { width: 8192, cols: 16, rows: 0 },
  ])('rejects $width wide in $cols × $rows', (level) => {
    expect(tileLevelSchema.safeParse(level).success).toBe(false);
  });
});

describe('tourGraphProblems', () => {
  it('finds nothing in a good tour', () => {
    expect(tourGraphProblems(sampleTour())).toEqual([]);
  });

  it('finds a start scene that does not exist', () => {
    expect(tourGraphProblems({ ...sampleTour(), startSceneId: 'attic' })).toEqual([
      'The start scene "attic" does not exist.',
    ]);
  });

  it('finds doors to the same room and to missing rooms', () => {
    const tour = { startSceneId: 'hall', scenes: [scene('hall', ['hall', 'attic'])] };
    expect(tourGraphProblems(tour)).toEqual([
      'Scene "hall" has a door to itself.',
      'Scene "hall" has a door to "attic", which does not exist.',
    ]);
  });

  it('finds rooms no door leads to', () => {
    const tour = { startSceneId: 'hall', scenes: [scene('hall', []), scene('garden', ['hall'])] };
    expect(tourGraphProblems(tour)).toEqual(['Scene "garden" cannot be reached from the start.']);
    expect(unreachableSceneIds(tour)).toEqual(['garden']);
    expect(tourDraftProblems(tour)).toEqual([]);
  });

  it('finds repeated scenes and info points', () => {
    const tour = {
      startSceneId: 'hall',
      scenes: [scene('hall', [], ['tap', 'tap']), scene('hall', [])],
    };
    expect(tourGraphProblems(tour)).toEqual([
      'Scene "hall" is listed twice.',
      'Scene "hall" has the info point "tap" twice.',
    ]);
  });

  it('walks a long chain of rooms', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `room-${i}`);
    const scenes = ids.map((id, i) => scene(id, ids[i + 1] ? [ids[i + 1] ?? ''] : []));
    expect(tourGraphProblems({ startSceneId: 'room-0', scenes })).toEqual([]);
  });
});

describe('mediaOrigin', () => {
  it.each([
    ['https://media.example.com/tours/a/base.jpg', 'https://media.example.com'],
    ['http://127.0.0.1:8790/room-1/base.jpg', 'http://127.0.0.1:8790'],
    ['https://media.example.com', 'https://media.example.com'],
    ['https://media.example.com?v=1', 'https://media.example.com'],
  ])('reads %s as %s', (url, origin) => {
    expect(mediaOrigin(url)).toBe(origin);
  });

  it.each(['about:blank', 'javascript:alert(1)', 'file:///etc/hosts', 'https://u:p@example.com/'])(
    'finds no origin in %s',
    (url) => {
      expect(mediaOrigin(url)).toBeUndefined();
    },
  );
});
