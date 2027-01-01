import type { TourImport, TourImportRoom } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import type { SentRoom } from './room-sender';
import { hasRoomsToSend, summaryOf, viewOfRoom } from './room-view';

const room = (id: string, change: Partial<TourImportRoom> = {}): TourImportRoom => ({
  id,
  name: { ckb: id },
  status: 'waiting',
  failure: null,
  mediaId: null,
  ...change,
});
const importOf = (...rooms: TourImportRoom[]): TourImport => ({
  id: 'import-1',
  listingId: 'house-1',
  status: 'running',
  rooms,
  startedAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:00:00.000Z',
});
const sent = (state: SentRoom['state'], sentBytes: number, more: Partial<SentRoom> = {}) => ({
  state,
  bytes: 100,
  sentBytes,
  ...more,
});

describe('viewOfRoom', () => {
  it('shows a room as being prepared from the moment it was sent, before the import says so', () => {
    const mine = sent('sent', 100, { sentAt: 1000 });
    expect(viewOfRoom(room('a', { status: 'uploading' }), mine, 900).kind).toBe('preparing');
    // The refusal still on screen was read before this file was there.
    const refused = room('a', { status: 'failed', failure: 'not_panorama', mediaId: 'old' });
    expect(viewOfRoom(refused, mine, 900).kind).toBe('preparing');
  });

  it('shows a refusal read after the room was sent, also of a file from another window', () => {
    const refused = room('a', { status: 'failed', failure: 'not_panorama', mediaId: 'theirs' });
    expect(viewOfRoom(refused, sent('sent', 100, { sentAt: 1000 }), 1001).kind).toBe('refused');
    expect(viewOfRoom(refused, sent('sent', 100), 1001).kind).toBe('refused');
  });
});

describe('hasRoomsToSend', () => {
  it.each([
    [[sent('sent', 100), sent('sending', 10)], true],
    [[sent('sent', 100), sent('failed', 10, { problem: 'offline' })], true],
    [[sent('sent', 100), sent('failed', 10, { problem: 'failed' })], false],
    [
      [sent('failed', 0, { problem: 'signed_out' }), sent('failed', 0, { problem: 'offline' })],
      false,
    ],
    [[], false],
  ])('case %#', (rooms, expected) => {
    expect(hasRoomsToSend(new Map(rooms.map((room, index) => [String(index), room])))).toBe(
      expected,
    );
  });
});

describe('how far the whole import is', () => {
  it('never goes back from sending to preparing to ready', () => {
    const steps: [TourImportRoom[], Record<string, SentRoom>][] = [
      [[room('a'), room('b')], { a: sent('sending', 0), b: sent('sending', 0) }],
      [[room('a'), room('b')], { a: sent('sending', 99), b: sent('sending', 40) }],
      [[room('a'), room('b')], { a: sent('sent', 100), b: sent('sending', 99) }],
      [
        [room('a', { status: 'processing' }), room('b')],
        { a: sent('sent', 100), b: sent('sent', 100) },
      ],
      [[room('a', { status: 'ready' }), room('b', { status: 'processing' })], {}],
      [[room('a', { status: 'ready' }), room('b', { status: 'ready' })], {}],
    ];
    const percents = steps.map(
      ([rooms, own]) => summaryOf(importOf(...rooms), new Map(Object.entries(own)), 0).percent,
    );
    expect(percents).toEqual([0, 34, 49, 50, 75, 100]);
  });

  it('counts nothing for a room that was refused, whoever sent it', () => {
    const rooms = importOf(
      room('a', { status: 'ready' }),
      room('b', { status: 'failed', failure: 'not_panorama', mediaId: 'm' }),
    );
    expect(summaryOf(rooms, new Map(), 0).percent).toBe(50);
    const mine = new Map([['b', sent('sent', 100, { sentAt: 1 })]]);
    expect(summaryOf(rooms, mine, 2)).toMatchObject({ percent: 50, troubled: 1 });
  });
});
