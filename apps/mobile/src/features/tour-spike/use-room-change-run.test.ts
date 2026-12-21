import { act, renderHook } from '@testing-library/react-native';
import { RUN_LENGTH, useRoomChangeRun } from './use-room-change-run';

describe('useRoomChangeRun', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it(`asks for ${RUN_LENGTH} rooms, each after the last one arrived, with the newest callback`, async () => {
    const asked: number[] = [];
    const { result, rerender } = await renderHook(
      ({ room }: { room: number }) => useRoomChangeRun(() => asked.push(room)),
      { initialProps: { room: 1 } },
    );
    await act(() => {
      result.current.start();
    });
    for (let room = 2; room <= RUN_LENGTH + 1; room++) {
      await rerender({ room });
      await act(() => {
        result.current.onSceneChanged();
        jest.runOnlyPendingTimers();
      });
    }
    expect(asked).toEqual(Array.from({ length: RUN_LENGTH }, (_, i) => i + 1));
    expect(result.current.state.changeTimes).toHaveLength(RUN_LENGTH);
    expect(result.current.state.isRunning).toBe(false);
  });

  it('ignores scene changes it did not ask for', async () => {
    const { result } = await renderHook(() => useRoomChangeRun(jest.fn()));
    await act(() => {
      result.current.onSceneChanged();
    });
    expect(result.current.state.changeTimes).toEqual([]);
  });
});
