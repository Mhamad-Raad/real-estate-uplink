import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReduceTransparency } from './reduce-transparency';

type Listener = (enabled: boolean) => void;

describe('useReduceTransparency', () => {
  let listener: Listener | undefined;
  const remove = jest.fn();

  beforeEach(() => {
    listener = undefined;
    remove.mockClear();
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, handler) => {
      listener = handler;
      return { remove };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads the setting, follows its changes and stops listening when gone', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
    const { result, unmount } = await renderHook(() => useReduceTransparency());
    expect(result.current).toBe(true);
    await act(() => {
      listener?.(false);
    });
    expect(result.current).toBe(false);
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('keeps the glass on when the setting cannot be read', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled')
      .mockRejectedValue(new Error('not available'));
    const { result } = await renderHook(() => useReduceTransparency());
    expect(result.current).toBe(false);
    await act(() => {
      listener?.(true);
    });
    expect(result.current).toBe(true);
  });
});
