import { act, renderHook } from '@testing-library/react-native';
import { CHANGE_TIMEOUT_MS, RUN_LENGTH, useRoomChangeRun } from './use-room-change-run';

const roomName = (room: number) => `room-${String(room)}`;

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
      ({ room }: { room: number }) =>
        useRoomChangeRun(() => {
          asked.push(room);
          return roomName(room);
        }),
      { initialProps: { room: 1 } },
    );
    await act(() => {
      result.current.start();
    });
    for (let room = 2; room <= RUN_LENGTH + 1; room++) {
      await rerender({ room });
      await act(() => {
        result.current.onSceneChanged(roomName(room - 1));
        jest.runOnlyPendingTimers();
      });
    }
    expect(asked).toEqual(Array.from({ length: RUN_LENGTH }, (_, i) => i + 1));
    expect(result.current.state).toMatchObject({ isRunning: false, hasFailed: false });
    expect(result.current.state.changeTimes).toHaveLength(RUN_LENGTH);
  });

  it('ignores scene changes it did not ask for, such as a door tapped during the run', async () => {
    const { result } = await renderHook(() => useRoomChangeRun(() => 'kitchen'));
    await act(() => {
      result.current.onSceneChanged('hall');
      result.current.start();
      result.current.onSceneChanged('garden');
    });
    expect(result.current.state).toMatchObject({ isRunning: true, changeTimes: [] });
  });

  it('stops when a change fails', async () => {
    const { result } = await renderHook(() => useRoomChangeRun(() => 'kitchen'));
    await act(() => {
      result.current.start();
      result.current.onChangeFailed();
    });
    expect(result.current.state).toEqual({ isRunning: false, changeTimes: [], hasFailed: true });
  });

  it('stops when a change never arrives', async () => {
    const { result } = await renderHook(() => useRoomChangeRun(() => 'kitchen'));
    await act(() => {
      result.current.start();
      jest.advanceTimersByTime(CHANGE_TIMEOUT_MS);
    });
    expect(result.current.state).toMatchObject({ isRunning: false, hasFailed: true });
  });

  it('does not stop for an error between changes', async () => {
    const { result } = await renderHook(() => useRoomChangeRun(() => 'kitchen'));
    await act(() => {
      result.current.start();
      result.current.onSceneChanged('kitchen');
      result.current.onChangeFailed();
    });
    expect(result.current.state).toMatchObject({ isRunning: true, hasFailed: false });
  });
});
