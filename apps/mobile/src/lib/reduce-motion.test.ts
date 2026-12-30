import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReduceMotion } from './reduce-motion';

type Listener = (enabled: boolean) => void;

describe('useReduceMotion', () => {
  let listener: Listener | undefined;
  const remove = jest.fn();
  const read = jest.fn<Promise<boolean>, []>();
  const listen = jest.fn();

  beforeEach(() => {
    listener = undefined;
    remove.mockClear();
    listen.mockClear();
    read.mockReset().mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(read);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, handler) => {
      listen();
      listener = handler;
      return { remove };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads the setting, follows its changes and stops listening when gone', async () => {
    const { result, unmount } = await renderHook(() => useReduceMotion());
    expect(result.current).toBe(true);
    await act(() => {
      listener?.(false);
    });
    expect(result.current).toBe(false);
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('listens and reads once for everything on the screen', async () => {
    const all = await renderHook(() => [useReduceMotion(), useReduceMotion(), useReduceMotion()]);
    expect(all.result.current).toEqual([true, true, true]);
    expect(listen).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    await all.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('keeps a change that comes before the first reading', async () => {
    let answer: (enabled: boolean) => void = () => undefined;
    read.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result, unmount } = await renderHook(() => useReduceMotion());
    await act(() => {
      listener?.(false);
    });
    await act(async () => {
      answer(true);
      await Promise.resolve();
    });
    expect(result.current).toBe(false);
    await unmount();
  });
});
