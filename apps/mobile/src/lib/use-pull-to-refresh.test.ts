import { act, renderHook } from '@testing-library/react-native';
import { usePullToRefresh } from './use-pull-to-refresh';

it('shows the loader from the pull until the answer', async () => {
  let answer: () => void = () => undefined;
  const refetch = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        answer = resolve;
      }),
  );
  const { result } = await renderHook(() => usePullToRefresh(refetch));
  expect(result.current.refreshing).toBe(false);
  await act(() => {
    result.current.onRefresh();
  });
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(result.current.refreshing).toBe(true);
  await act(() => {
    answer();
  });
  expect(result.current.refreshing).toBe(false);
});
