import { type StaffApi, UplinkApiError } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { decodeRoomPack } from '@uplink/contracts';
import { SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it, vi } from 'vitest';
import { folderOfFiles } from './export-folder';
import { RoomSender, type SentRoom } from './room-sender';
import { findRoomFiles } from './rooms-to-send';
import { FIXTURE_XML, pickedExport, tilePaths } from './testing';

const HOUSE = sampleListingId(1);

const setup = async (
  change: (staff: StaffApi) => Partial<StaffApi> = () => ({}),
  files = pickedExport(),
) => {
  const real = createSampleApi({ now: () => SAMPLE_EPOCH }).staff;
  const api: StaffApi = { ...real, ...change(real) };
  const plan = await real.startTourImport(HOUSE, { panoXml: FIXTURE_XML });
  const result = folderOfFiles(files);
  if ('problem' in result) throw new Error(result.problem);
  const found = await findRoomFiles(result.folder, plan);
  if (!('rooms' in found)) throw new Error('Files are missing');
  let last: ReadonlyMap<string, SentRoom> = new Map();
  const [first = '', second = ''] = plan.import.rooms.map(({ id }) => id);
  const make = (arrived: readonly string[] = []) =>
    new RoomSender({
      api,
      importId: plan.import.id,
      rooms: found.rooms,
      arrived: new Set(arrived),
      onChange: (rooms) => {
        last = rooms;
      },
      onNews: () => Promise.resolve(),
    });
  const states = () => [first, second].map((id) => last.get(id)?.state);
  const settled = () =>
    vi.waitFor(() => {
      expect(states().every((state) => state === 'sent' || state === 'failed')).toBe(true);
    });
  const statuses = async () =>
    (await real.getTourImport(HOUSE))?.rooms.map(({ status }) => status) ?? [];
  return {
    make,
    states,
    settled,
    statuses,
    first,
    second,
    room: (id: string) => last.get(id),
    real,
    plan,
  };
};

const no = (code: 'NETWORK' | 'UNAUTHENTICATED') => () =>
  Promise.reject(new UplinkApiError(code, 'no'));

describe('RoomSender', () => {
  it('sends every room as one pack, its files in the order the API gave', async () => {
    const parts: Blob[] = [];
    const { make, settled, states, room, first } = await setup((staff) => ({
      sendUploadPart: (url, part, options) => {
        parts.push(part);
        return staff.sendUploadPart(url, part, options);
      },
    }));
    make().start();
    await settled();
    expect(states()).toEqual(['sent', 'sent']);
    expect(room(first)?.sentBytes).toBe(room(first)?.bytes);
    const [pack] = parts;
    if (pack === undefined) throw new Error('Nothing was sent');
    const read = decodeRoomPack(new Uint8Array(await pack.arrayBuffer()), 54);
    if (!read.ok) throw new Error(read.problem);
    expect(read.files.map((file) => new TextDecoder().decode(file))).toEqual(tilePaths('node2'));
  });

  it('reads no file of a room before its turn, and none the API did not ask for', async () => {
    const files = pickedExport();
    const read = files.map((file) => vi.spyOn(file, 'arrayBuffer'));
    const { make, settled } = await setup(undefined, files);
    expect(read.every((spy) => spy.mock.calls.length === 0)).toBe(true);
    make().start();
    await settled();
    const touched = files.filter((_, index) => read[index]?.mock.calls.length === 1);
    expect(touched).toHaveLength(2 * 54);
    expect(touched.every(({ webkitRelativePath }) => webkitRelativePath.includes('/tiles/'))).toBe(
      true,
    );
  });

  it('leaves out rooms that arrived before', async () => {
    const started = vi.fn();
    const { make, settled, states, first, second } = await setup((staff) => ({
      startTourRoomUpload: (id, roomId, ...rest) => {
        started(roomId);
        return staff.startTourRoomUpload(id, roomId, ...rest);
      },
    }));
    make([first]).start();
    await settled();
    expect(states()).toEqual(['sent', 'sent']);
    expect(started.mock.calls).toEqual([[second]]);
  });

  it('goes on by itself with the rooms that lost the connection', async () => {
    let isOffline = true;
    const { make, settled, room, first, statuses } = await setup((staff) => ({
      sendUploadPart: (...args) => (isOffline ? no('NETWORK')() : staff.sendUploadPart(...args)),
    }));
    const sender = make();
    sender.start();
    await settled();
    expect(room(first)).toMatchObject({ state: 'failed', problem: 'offline' });
    isOffline = false;
    sender.goOn();
    await settled();
    expect(room(first)?.state).toBe('sent');
    expect(await statuses()).not.toContain('uploading');
  });

  it('goes on after a newer read, and waits longer each time it does not help', async () => {
    const { make, settled, room, first } = await setup(() => ({ sendUploadPart: no('NETWORK') }));
    const sender = make();
    sender.start();
    await settled();
    const failsAgain = async (readAt: number) => {
      sender.goOn(readAt);
      const isTrying = room(first)?.state !== 'failed';
      await settled();
      return isTrying;
    };
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      // Read before it failed: that says nothing about the connection now.
      expect(await failsAgain(now - 60_000)).toBe(false);
      expect(await failsAgain(now + 1)).toBe(true);
      expect(await failsAgain(now + 14_000)).toBe(false);
      expect(await failsAgain(now + 16_000)).toBe(true);
      expect(await failsAgain(now + 29_000)).toBe(false);
      for (let times = 0; times < 8; times += 1) await failsAgain(now + 3_600_000);
      // Never longer than five minutes.
      expect(await failsAgain(now + 299_000)).toBe(false);
      expect(await failsAgain(now + 301_000)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  it('does not go on by itself once the session ended or the import was stopped', async () => {
    let problem: 'NETWORK' | 'UNAUTHENTICATED' = 'NETWORK';
    const start = vi.fn(() => no(problem)());
    const { make, settled, room, first, second } = await setup(() => ({
      startTourRoomUpload: start,
    }));
    const sender = make();
    sender.start();
    await settled();
    problem = 'UNAUTHENTICATED';
    sender.retry(second);
    await settled();
    start.mockClear();
    sender.goOn();
    sender.goOn(Date.now() + 1000);
    expect(room(first)).toMatchObject({ state: 'failed', problem: 'offline' });
    sender.close();
    sender.goOn();
    await Promise.resolve();
    expect(start).not.toHaveBeenCalled();
  });

  it('asks nothing more of the API once the session ended', async () => {
    const start = vi.fn(no('UNAUTHENTICATED'));
    const { make, settled, room, second } = await setup(() => ({ startTourRoomUpload: start }));
    make().start();
    await settled();
    expect(room(second)?.problem).toBe('signed_out');
    expect(start.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('says so when a file cannot be read any more, and sends the other room', async () => {
    const files = pickedExport();
    const gone = files.find(({ webkitRelativePath: path }) => path.includes('node2'));
    if (gone === undefined) throw new Error('No tile');
    vi.spyOn(gone, 'arrayBuffer').mockRejectedValue(new DOMException('gone', 'NotReadableError'));
    const { make, settled, states, room, first } = await setup(undefined, files);
    make().start();
    await settled();
    expect(states()).toEqual(['failed', 'sent']);
    expect(room(first)?.problem).toBe('unreadable');
  });

  it('counts a room as sent when the API has it already', async () => {
    const { make, settled, states } = await setup(() => ({
      startTourRoomUpload: () =>
        Promise.reject(
          new UplinkApiError('VALIDATION_FAILED', 'no', { details: { rule: 'room_already_sent' } }),
        ),
    }));
    make().start();
    await settled();
    expect(states()).toEqual(['sent', 'sent']);
  });

  it('sends the next rooms while the import cannot be read', async () => {
    const { real, plan, first } = await setup();
    const upload = await real.startTourRoomUpload(plan.import.id, first, { bytes: 5 });
    const started = vi.fn(() => Promise.resolve({ ...upload, parts: [] }));
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const seen: (string | undefined)[] = [];
    const sender = new RoomSender({
      api: {
        ...real,
        startTourRoomUpload: started,
        completeUpload: () => Promise.resolve(upload.media),
      },
      importId: plan.import.id,
      rooms: ids.map((id) => ({ id, files: [new File([id], id)], bytes: 9 })),
      arrived: new Set(),
      onChange: (rooms) => {
        seen.splice(0, seen.length, ...ids.map((id) => rooms.get(id)?.state));
      },
      // As with a hidden tab after one failed read: React Query waits with the next one.
      onNews: () => new Promise(() => undefined),
    });
    sender.start();
    await vi.waitFor(() => {
      expect(seen).toEqual(ids.map(() => 'sent'));
    });
    expect(started).toHaveBeenCalledTimes(5);
  });

  it('stops at once when it is closed', async () => {
    const { make, states, statuses } = await setup(() => ({
      sendUploadPart: (_url, _part, options) =>
        new Promise((_, reject) => {
          options?.signal?.addEventListener('abort', () => {
            reject(new DOMException('stopped', 'AbortError'));
          });
        }),
    }));
    const sender = make();
    sender.start();
    await vi.waitFor(async () => {
      expect(await statuses()).toEqual(['uploading', 'uploading']);
    });
    sender.close();
    await Promise.resolve();
    expect(states()).toEqual(['sending', 'sending']);
  });
});

describe('findRoomFiles', () => {
  it('counts files that are missing or empty, and names one', async () => {
    const { plan } = await setup();
    const files = pickedExport().filter(
      ({ webkitRelativePath }) => !webkitRelativePath.includes('node5/cf_0'),
    );
    const result = folderOfFiles(files);
    if ('problem' in result) throw new Error(result.problem);
    expect(await findRoomFiles(result.folder, plan)).toEqual({
      missing: 9,
      example: 'tiles/node5/cf_0/l_1/c_0/tile_0.jpg',
    });
  });
});
