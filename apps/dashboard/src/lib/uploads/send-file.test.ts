import { UplinkApiError } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { StaffApi } from '@uplink/api-client';
import type { MediaUploadLinks } from '@uplink/contracts';
import { SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it, vi } from 'vitest';
import { sendFile } from './send-file';

const HOUSE = sampleListingId(1);
const MB = 1024 * 1024;
/** Three parts on the sample API, which takes parts of 1 MB. */
const file = new File([new Uint8Array(2.5 * MB)], 'front.jpg');

const setup = (change: (staff: StaffApi) => Partial<StaffApi> = () => ({})) => {
  const clock = { now: SAMPLE_EPOCH };
  const real = createSampleApi({ now: () => clock.now }).staff;
  const staff: StaffApi = { ...real, ...change(real) };
  const onStarted = vi.fn<(mediaId: string) => void>();
  const onProgress = vi.fn<(bytes: number) => void>();
  const controller = new AbortController();
  const send = (mediaId?: string) =>
    sendFile(
      {
        api: staff,
        startUpload: () =>
          staff.startMediaUpload(HOUSE, {
            kind: 'photo',
            contentType: 'image/jpeg',
            bytes: file.size,
          }),
      },
      {
        file,
        signal: controller.signal,
        onStarted,
        onProgress,
        ...(mediaId !== undefined && { mediaId }),
      },
    );
  const statusOf = async (mediaId: string) =>
    (await real.listListingMedia(HOUSE)).find(({ id }) => id === mediaId)?.status;
  const startedId = () => onStarted.mock.calls[0]?.[0] ?? '';
  return { clock, real, send, onStarted, onProgress, controller, statusOf, startedId };
};

const failOnce = (staff: StaffApi, code: 'FORBIDDEN' | 'NETWORK', onCall: number) => {
  let calls = 0;
  const sendUploadPart: StaffApi['sendUploadPart'] = (...args) => {
    calls += 1;
    if (calls === onCall) return Promise.reject(new UplinkApiError(code, 'no'));
    return staff.sendUploadPart(...args);
  };
  return { sendUploadPart: vi.fn(sendUploadPart) };
};

describe('sendFile', () => {
  it('sends every part, reports the bytes and hands the file to the worker', async () => {
    const { send, onProgress, statusOf, startedId } = setup();
    await send();
    const reported = onProgress.mock.calls.map(([bytes]) => bytes);
    expect(reported).toEqual([...reported].sort((a, b) => a - b));
    expect(reported.at(-1)).toBe(file.size);
    expect(await statusOf(startedId())).toBe('processing');
  });

  it.each(['FORBIDDEN', 'NETWORK'] as const)(
    'asks for new links when a part answers %s, and sends only what is missing',
    async (code) => {
      let parts: ReturnType<typeof failOnce> | undefined;
      const { send, statusOf, startedId } = setup((staff) => (parts = failOnce(staff, code, 2)));
      await send();
      // Part 1, part 2 refused, parts 2 and 3 on the new links.
      expect(parts?.sendUploadPart).toHaveBeenCalledTimes(4);
      expect(await statusOf(startedId())).toBe('processing');
    },
  );

  it('gives up when new links do not help, and goes on from there on the next try', async () => {
    let isOffline = true;
    const { send, startedId, onStarted, statusOf } = setup((staff) => ({
      sendUploadPart: (...args) =>
        isOffline
          ? Promise.reject(new UplinkApiError('NETWORK', 'no'))
          : staff.sendUploadPart(...args),
    }));
    await expect(send()).rejects.toMatchObject({ code: 'NETWORK' });
    isOffline = false;
    await send(startedId());
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(await statusOf(startedId())).toBe('processing');
  });

  it('starts again when the upload was cleared in the meantime', async () => {
    const { send, real, onStarted, startedId } = setup();
    const { media } = await real.startMediaUpload(HOUSE, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: file.size,
    });
    await real.removeMedia(media.id);
    await send(media.id);
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(startedId()).not.toBe(media.id);
  });

  it('starts again when the upload is too old to go on, and never calls it sent', async () => {
    const { clock, send, real, startedId, statusOf } = setup();
    const { media } = await real.startMediaUpload(HOUSE, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: file.size,
    });
    clock.now = new Date(SAMPLE_EPOCH.getTime() + 60 * 60_000);
    await send(media.id);
    expect(startedId()).not.toBe(media.id);
    expect(await statusOf(startedId())).toBe('processing');
    // The old one takes no place on the house.
    expect(await statusOf(media.id)).toBeUndefined();
  });

  it('does not blame the role when storage refuses every link', async () => {
    const { send } = setup(() => ({
      sendUploadPart: () => Promise.reject(new UplinkApiError('FORBIDDEN', 'no')),
    }));
    await expect(send()).rejects.toMatchObject({ code: 'INTERNAL' });
  });

  it('counts a finish whose answer was lost as sent', async () => {
    const { send, startedId } = setup((staff) => {
      let isLost = false;
      return {
        completeUpload: async (id) => {
          const media = await staff.completeUpload(id);
          if (isLost) return media;
          isLost = true;
          throw new UplinkApiError('NETWORK', 'lost');
        },
      };
    });
    await expect(send()).rejects.toMatchObject({ code: 'NETWORK' });
    await expect(send(startedId())).resolves.toBeUndefined();
  });

  it('sends what storage says is missing when it finishes, but not forever', async () => {
    const renewed = vi.fn<(id: string) => Promise<MediaUploadLinks>>();
    const { send } = setup((staff) => ({
      completeUpload: () =>
        Promise.reject(
          new UplinkApiError('VALIDATION_FAILED', 'no', {
            details: { rule: 'upload_incomplete' },
          }),
        ),
      renewUploadLinks: renewed.mockImplementation((id) => staff.renewUploadLinks(id)),
    }));
    await expect(send()).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(renewed).toHaveBeenCalledTimes(1);
  });

  it('stops between parts when it is cancelled', async () => {
    const { send, controller, onProgress, statusOf, startedId } = setup();
    onProgress.mockImplementation(() => {
      controller.abort();
    });
    await expect(send()).rejects.toThrow();
    expect(await statusOf(startedId())).toBe('uploading');
  });
});
