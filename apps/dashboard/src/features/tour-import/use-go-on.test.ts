import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGoOn } from './use-go-on';

const HALF_MINUTE = 30_000;
const show = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
};

const setup = (hasRooms = true) => {
  const sender = { current: { goOn: vi.fn() } };
  const refetch = vi.fn();
  const read = { dataUpdatedAt: 1000, refetch };
  const hook = renderHook(
    (props: Partial<typeof read> & { hasRooms?: boolean }) => {
      const { hasRooms: has = hasRooms, ...change } = props;
      useGoOn({ ...read, ...change }, sender, has);
    },
    { initialProps: {} },
  );
  return { ...hook, goOn: sender.current.goOn, refetch };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('going on with rooms that lost the connection', () => {
  it('says when the import was read, also after a failed read, so the pauses count', () => {
    const { rerender, goOn } = setup();
    // A failed read changes nothing here.
    rerender({});
    rerender({ dataUpdatedAt: 2000 });
    expect(goOn.mock.calls).toEqual([[1000], [2000]]);
  });

  it('does not wait once the browser is back online', () => {
    const { goOn } = setup();
    goOn.mockClear();
    window.dispatchEvent(new Event('online'));
    expect(goOn.mock.calls).toEqual([[]]);
  });

  it('keeps reading slowly in a hidden tab while there are rooms to send, and only then', () => {
    show('hidden');
    const { rerender, unmount, refetch } = setup();
    vi.advanceTimersByTime(HALF_MINUTE);
    expect(refetch).toHaveBeenCalledTimes(2);
    // On screen the import is read by its own clock.
    show('visible');
    vi.advanceTimersByTime(HALF_MINUTE);
    expect(refetch).toHaveBeenCalledTimes(2);
    show('hidden');
    rerender({ hasRooms: false });
    vi.advanceTimersByTime(HALF_MINUTE);
    expect(refetch).toHaveBeenCalledTimes(2);
    rerender({ hasRooms: true });
    unmount();
    vi.advanceTimersByTime(HALF_MINUTE);
    expect(refetch).toHaveBeenCalledTimes(2);
  });
});
