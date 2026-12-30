import { act, renderHook } from '@testing-library/react-native';
import { useEffect as mockUseEffect } from 'react';
import { useReduceMotion } from '@/lib/reduce-motion';
import { mockScreen } from '@/lib/tests/navigation';
import { useTourDoor } from './tour-door';

let mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useNavigation: () => mockStack.navigation,
  useFocusEffect: (effect: () => void) => {
    mockUseEffect(() => {
      effect();
      return mockStack.navigation.addListener('focus', effect);
    }, [effect]);
  },
}));
jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: jest.fn(() => false) }));

const ONE_SECOND = 1000;
const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

/** React sets timers too, so this looks only at the door's own. */
const expectNoLongerWaiting = () => {
  const wasSet = jest.mocked(setTimeout).mock;
  const index = wasSet.calls.findIndex(([, ms]) => ms === ONE_SECOND);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(clearTimeout).toHaveBeenCalledWith(wasSet.results[index]?.value);
};

/** A house page whose tour push does nothing, unless the test covers the page itself. */
const showDoor = async () => {
  const onTour = jest.fn();
  const view = await renderHook(() => useTourDoor(onTour));
  const open = () =>
    act(() => {
      view.result.current.open(300);
    });
  const enter = () =>
    act(() => {
      view.result.current.enter();
    });
  return { onTour, open, enter, doorY: () => view.result.current.doorY, unmount: view.unmount };
};

beforeEach(() => {
  mockStack = mockScreen();
  jest.mocked(useReduceMotion).mockReturnValue(false);
  jest.useFakeTimers();
  jest.spyOn(globalThis, 'setTimeout');
  jest.spyOn(globalThis, 'clearTimeout');
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('closes the door again when the tour never opens', async () => {
  const { onTour, open, enter, doorY } = await showDoor();
  await open();
  await enter();
  await wait(ONE_SECOND - 100);
  expect(doorY()).toBe(300);
  await wait(200);
  expect(doorY()).toBeNull();
  await open();
  await enter();
  expect(onTour).toHaveBeenCalledTimes(2);
});

it('lets the visitor try again with Reduce Motion too', async () => {
  jest.mocked(useReduceMotion).mockReturnValue(true);
  const { onTour, open } = await showDoor();
  await open();
  await open();
  expect(onTour).toHaveBeenCalledTimes(1);
  await wait(ONE_SECOND + 100);
  await open();
  expect(onTour).toHaveBeenCalledTimes(2);
});

it('stays open under a tour that opened, and stops waiting', async () => {
  const { open, enter, doorY } = await showDoor();
  await open();
  await enter();
  await act(() => {
    mockStack.cover();
  });
  expectNoLongerWaiting();
  await wait(ONE_SECOND * 2);
  expect(doorY()).toBe(300);
});

it('still gives a way back when a swipe back is cancelled', async () => {
  const { open, enter, doorY } = await showDoor();
  await open();
  await enter();
  await act(() => {
    mockStack.startSwipeBack();
  });
  await wait(ONE_SECOND + 100);
  expect(doorY()).toBeNull();
});

it('stops waiting when the page closes', async () => {
  const { open, enter, unmount } = await showDoor();
  await open();
  await enter();
  await unmount();
  expectNoLongerWaiting();
});

it('enters only through a door that is opening', async () => {
  const { onTour, open, enter } = await showDoor();
  await enter();
  expect(onTour).not.toHaveBeenCalled();
  await open();
  await enter();
  await enter();
  expect(onTour).toHaveBeenCalledTimes(1);
});
