import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withTileRetries } from '../src/tile-retries.ts';

const ROOM = 'https://media.example.com/hall/base.jpg';
const TILE = 'https://media.example.com/hall/tiles/0/3_1.jpg';
const picture = {} as HTMLImageElement;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const aborted = () => {
  const error = new Error('Loading was aborted.');
  error.name = 'AbortError';
  return error;
};

/** How a load ended, once every wait is over. */
const outcome = async (load: Promise<unknown>) => {
  const ended = load.then(
    () => 'loaded',
    (error: unknown) => (error instanceof Error ? error.message : 'failed'),
  );
  await vi.runAllTimersAsync();
  return ended;
};

describe('withTileRetries', () => {
  it('asks again for a tile that failed', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('weak signal')).mockResolvedValue(picture);
    expect(await outcome(withTileRetries(load, () => true)(TILE, undefined, ROOM))).toBe('loaded');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives up after three tries', async () => {
    const load = vi.fn().mockRejectedValue(new Error('gone'));
    expect(await outcome(withTileRetries(load, () => true)(TILE, undefined, ROOM))).toBe('gone');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('leaves it when the visitor has left the room, and when the load was stopped', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('weak signal'));
    expect(await outcome(withTileRetries(failing, () => false)(TILE, undefined, ROOM))).toBe(
      'weak signal',
    );
    expect(failing).toHaveBeenCalledTimes(1);
    const stopped = vi.fn().mockRejectedValue(aborted());
    await outcome(withTileRetries(stopped, () => true)(TILE, undefined, ROOM));
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it("does not try a room's first image again: the app asks the visitor", async () => {
    const load = vi.fn().mockRejectedValue(new Error('no room'));
    expect(await outcome(withTileRetries(load, () => true)(ROOM, undefined, ROOM))).toBe('no room');
    expect(load).toHaveBeenCalledTimes(1);
  });
});
