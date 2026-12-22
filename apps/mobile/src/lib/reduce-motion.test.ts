import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReduceMotion } from './reduce-motion';

type Listener = (enabled: boolean) => void;

describe('useReduceMotion', () => {
  let listener: Listener | undefined;
  const remove = jest.fn();

  beforeEach(() => {
    listener = undefined;
    remove.mockClear();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, handler) => {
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
});
