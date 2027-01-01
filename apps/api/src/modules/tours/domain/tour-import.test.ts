import { describe, expect, it } from 'vitest';
import { importOf, sceneOf, tourOf } from '../../../../tests/support/tour-fixtures.ts';
import {
  draftOf,
  ensureFileCounts,
  ensureListingTakesTours,
  ensureRunning,
  importToContinue,
  MAX_FILES_PER_ROOM,
  roomToSend,
} from './tour-import.ts';

describe('starting an import', () => {
  it('goes on with the same folder and refuses another while one runs', () => {
    const running = importOf();
    expect(importToContinue(running, 'hash-a')).toBe(running);
    expect(() => importToContinue(running, 'hash-b')).toThrow(/import_running/);
  });

  it('starts anew when there is none, or it ended', () => {
    expect(importToContinue(null, 'hash-a')).toBeNull();
    expect(importToContinue(importOf([], { status: 'cancelled' }), 'hash-a')).toBeNull();
  });

  it('is not for an archived house', () => {
    expect(() => {
      ensureListingTakesTours('archived');
    }).toThrow(/listing_archived/);
    expect(() => {
      ensureListingTakesTours('sold');
    }).not.toThrow();
  });

  it.each([
    ['a room with too many files', [MAX_FILES_PER_ROOM + 1], true],
    ['too many files in all', [6000, 6000, 6000, 2001], true],
    ['as many as fit', [6000, 6000, 6000, 2000], false],
  ])('counts %s', (_, counts, refused) => {
    const check = () => {
      ensureFileCounts(counts);
    };
    if (refused) expect(check).toThrow(/too_many_files/);
    else expect(check).not.toThrow();
  });
});

describe('the room to send', () => {
  it.each([null, 'uploading', 'failed'] as const)('may be sent when it is %s', (status) => {
    expect(roomToSend(importOf([status]), 'import-room-1')?.key).toBe('room-1');
  });

  it.each(['processing', 'ready'] as const)('is not sent twice when it is %s', (status) => {
    expect(() => roomToSend(importOf([status]), 'import-room-1')).toThrow(/room_already_sent/);
  });

  it('is none of another import, and none once the import ended', () => {
    expect(roomToSend(importOf(), 'import-room-9')).toBeNull();
    expect(() => {
      ensureRunning(importOf([], { status: 'expired' }));
    }).toThrow(/import_ended/);
  });
});

describe('the draft of an import', () => {
  it('waits for every room', () => {
    expect(draftOf(importOf(['ready', 'processing']), null)).toBeNull();
    expect(draftOf(importOf(['ready', null]), null)).toBeNull();
    expect(draftOf(importOf([], { rooms: [] }), null)).toBeNull();
  });

  it('is the folder, for a first tour', () => {
    const draft = draftOf(importOf(['ready', 'ready']), null);
    expect(draft).toMatchObject({
      startSceneId: 'room-1',
      scenes: [
        { id: 'room-1', mediaId: 'new-1', name: { en: 'Folder 1' }, floor: 0 },
        { id: 'room-2', mediaId: 'new-2', name: { en: 'Folder 2' }, floor: 0 },
      ],
    });
  });

  it('keeps floors, and names staff wrote but not ours, by the room in the folder', () => {
    const written = { ckb: 'ژووری میوان' };
    // The second room of the folder was the first of the tour before.
    const current = tourOf({
      scenes: [
        sceneOf(1, { sourceRoomId: 'node2', name: written, isNameByStaff: true, floor: 1 }),
        sceneOf(2, { sourceRoomId: 'node1', floor: -1 }),
      ],
    });
    const draft = draftOf(importOf(['ready', 'ready']), current);
    expect(draft?.scenes).toMatchObject([
      { sourceRoomId: 'node1', name: { en: 'Folder 1' }, isNameByStaff: false, floor: -1 },
      { sourceRoomId: 'node2', name: written, isNameByStaff: true, floor: 1 },
    ]);
  });
});
