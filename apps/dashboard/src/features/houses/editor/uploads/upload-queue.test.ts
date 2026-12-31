import { UplinkApiError } from '@uplink/api-client';
import type { StaffMedia } from '@uplink/contracts';
import { describe, expect, it, vi } from 'vitest';
import { type SendRequest, UploadQueue, type UploadRow } from './upload-queue';

const fileOf = (name: string) => new File(['12345678'], name, { type: 'image/jpeg' });

/** A queue whose files the test finishes by hand. */
const setup = () => {
  let rows: readonly UploadRow[] = [];
  const running = new Map<string, { request: SendRequest; end: (error?: Error) => void }>();
  const discard = vi.fn<(mediaId: string, file: { name: string; isWhole: boolean }) => void>();
  const send = vi.fn(
    (request: SendRequest) =>
      new Promise<StaffMedia | undefined>((resolve, reject) => {
        request.onStarted(`media-${request.file.name}`);
        const end = (error?: Error) => {
          running.delete(request.file.name);
          if (error) reject(error);
          else resolve(undefined);
        };
        request.signal.addEventListener('abort', () => {
          end(new DOMException('cancelled', 'AbortError'));
        });
        running.set(request.file.name, { request, end });
      }),
  );
  const onArrived = vi.fn(() => Promise.resolve());
  const queue = new UploadQueue({
    send,
    onArrived,
    discard,
    onChange: (next) => {
      rows = next;
    },
  });
  const add = (...names: string[]) =>
    names.map((name) => queue.add({ file: fileOf(name), contentType: 'image/jpeg' }));
  const row = (name: string) => rows.find((item) => item.name === name);
  const isRunning = (...names: string[]) =>
    vi.waitFor(() => {
      expect([...running.keys()]).toEqual(names);
    });
  return { queue, add, row, rows: () => rows, running, isRunning, send, discard, onArrived };
};

const offline = () => new UplinkApiError('NETWORK', 'no');

describe('the upload queue', () => {
  it('sends three files at once and the next when one is done, over every pick', async () => {
    const { add, isRunning, running, row } = setup();
    add('a', 'b');
    await isRunning('a', 'b');
    add('c', 'd');
    await isRunning('a', 'b', 'c');
    expect(row('d')).toMatchObject({ state: 'waiting' });
    running.get('b')?.end();
    await isRunning('a', 'c', 'd');
    expect(row('b')).toMatchObject({ state: 'sent', mediaId: 'media-b', percent: 100 });
  });

  it('shows how far a file is', async () => {
    const { add, isRunning, running, row } = setup();
    add('a');
    await isRunning('a');
    running.get('a')?.request.onProgress(2);
    expect(row('a')).toMatchObject({ state: 'sending', percent: 25 });
  });

  it('refuses the same file twice, also after it was sent', async () => {
    const { queue, isRunning, running, row } = setup();
    const file = fileOf('a');
    const item = { file, contentType: 'image/jpeg' } as const;
    expect(queue.add(item)).toBe(true);
    expect(queue.add(item)).toBe(false);
    await isRunning('a');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(row('a')?.state).toBe('sent');
    });
    expect(queue.add(item)).toBe(false);
    queue.remove(row('a')?.id ?? '');
    expect(queue.add(item)).toBe(true);
  });

  it('says why a file failed, and tries the same upload again', async () => {
    const { queue, add, isRunning, running, row } = setup();
    add('a');
    await isRunning('a');
    running.get('a')?.end(offline());
    await vi.waitFor(() => {
      expect(row('a')).toMatchObject({ state: 'failed', problem: 'offline' });
    });
    queue.retry(row('a')?.id ?? '');
    await isRunning('a');
    expect(running.get('a')?.request.mediaId).toBe('media-a');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(row('a')?.state).toBe('sent');
    });
  });

  it('cancels a file being sent, clears it from the house, and never sends one that waited', async () => {
    const { queue, add, isRunning, running, row, send, discard, rows } = setup();
    add('a', 'b', 'c', 'd');
    await isRunning('a', 'b', 'c');
    queue.remove(row('d')?.id ?? '');
    queue.remove(row('a')?.id ?? '');
    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalledWith('media-a', expect.anything());
    });
    running.get('b')?.end();
    await isRunning('c');
    expect(rows().map(({ name }) => name)).toEqual(['b', 'c']);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('stops everything when the session ended, and goes on after a retry', async () => {
    const { queue, add, isRunning, running, rows, row, send } = setup();
    add('a', 'b', 'c', 'd');
    await isRunning('a', 'b', 'c');
    running.get('a')?.end(new UplinkApiError('UNAUTHENTICATED', 'no'));
    await vi.waitFor(() => {
      expect(rows().map(({ problem }) => problem)).toEqual(Array(4).fill('signed_out'));
    });
    expect(send).toHaveBeenCalledTimes(3);
    queue.retry(row('d')?.id ?? '');
    await isRunning('d');
  });

  it('keeps a photo that arrived when the page is left before the list shows it', async () => {
    const { queue, add, isRunning, running, onArrived, discard } = setup();
    let listShown: () => void = () => undefined;
    onArrived.mockImplementation(
      () =>
        new Promise((resolve) => {
          listShown = resolve;
        }),
    );
    add('a');
    await isRunning('a');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(onArrived).toHaveBeenCalled();
    });
    queue.close();
    listShown();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(discard).not.toHaveBeenCalled();
  });

  it('keeps a photo that may have arrived, though the answer was lost, when the page is left', async () => {
    const { queue, add, isRunning, running, row, discard } = setup();
    add('a');
    await isRunning('a');
    running.get('a')?.request.onProgress(8);
    running.get('a')?.end(offline());
    await vi.waitFor(() => {
      expect(row('a')?.state).toBe('failed');
    });
    queue.close();
    expect(discard).not.toHaveBeenCalled();
  });

  it('clears a photo cancelled at the end, also when the page is left right after', async () => {
    const { queue, add, isRunning, running, row, send, discard } = setup();
    send.mockImplementation((request) => {
      request.onStarted('media-a');
      return new Promise((resolve) => {
        running.set('a', {
          request,
          end: () => {
            resolve(undefined);
          },
        });
      });
    });
    add('a');
    await isRunning('a');
    queue.remove(row('a')?.id ?? '');
    queue.close();
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalledWith('media-a', expect.anything());
    });
  });

  it('clears a photo cancelled after it arrived', async () => {
    const { queue, add, isRunning, running, row, onArrived, discard } = setup();
    onArrived.mockImplementation(() => {
      queue.remove(row('a')?.id ?? '');
      return Promise.resolve();
    });
    add('a');
    await isRunning('a');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalledWith('media-a', expect.anything());
    });
  });

  it('clears a file cancelled at the end before anything else is read', async () => {
    const { queue, add, row, send, onArrived, discard } = setup();
    let end: () => void = () => undefined;
    send.mockImplementation((request) => {
      request.onStarted('media-a');
      request.onProgress(8);
      return new Promise((resolve) => {
        end = () => {
          resolve(undefined);
        };
      });
    });
    add('a');
    await vi.waitFor(() => {
      expect(row('a')?.percent).toBe(100);
    });
    queue.remove(row('a')?.id ?? '');
    end();
    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalledExactlyOnceWith('media-a', { name: 'a', isWhole: true });
    });
    expect(onArrived).not.toHaveBeenCalled();
  });

  it('clears a file cancelled while the list is read, without waiting for the list', async () => {
    const { queue, add, isRunning, running, row, onArrived, discard } = setup();
    onArrived.mockReturnValue(new Promise(() => undefined));
    add('a');
    await isRunning('a');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(onArrived).toHaveBeenCalled();
    });
    queue.remove(row('a')?.id ?? '');
    expect(discard).toHaveBeenCalledExactlyOnceWith('media-a', { name: 'a', isWhole: true });
  });

  it('clears a cancelled file also when the same one was picked again', async () => {
    const { queue, row, send, discard } = setup();
    const ends: (() => void)[] = [];
    send.mockImplementation((request) => {
      request.onStarted(`media-${String(ends.length + 1)}`);
      request.onProgress(8);
      return new Promise((resolve) => {
        ends.push(() => {
          resolve(undefined);
        });
      });
    });
    const item = { file: fileOf('a'), contentType: 'image/jpeg' } as const;
    queue.add(item);
    await vi.waitFor(() => {
      expect(ends).toHaveLength(1);
    });
    queue.remove(row('a')?.id ?? '');
    expect(queue.add(item)).toBe(true);
    await vi.waitFor(() => {
      expect(ends).toHaveLength(2);
    });
    ends[0]?.();
    await vi.waitFor(() => {
      expect(discard).toHaveBeenCalledExactlyOnceWith('media-1', { name: 'a', isWhole: true });
    });
    expect(row('a')).toMatchObject({ state: 'sending', mediaId: 'media-2' });
    ends[1]?.();
    await vi.waitFor(() => {
      expect(row('a')?.state).toBe('sent');
    });
    expect(discard).toHaveBeenCalledOnce();
  });

  it('clears what was not finished when the page is left', async () => {
    const { queue, add, isRunning, running, row, discard } = setup();
    add('a', 'b');
    await isRunning('a', 'b');
    running.get('a')?.end();
    await vi.waitFor(() => {
      expect(row('a')?.state).toBe('sent');
    });
    queue.close();
    await vi.waitFor(() => {
      expect(discard.mock.calls.map(([id]) => id)).toEqual(['media-b']);
    });
  });
});
