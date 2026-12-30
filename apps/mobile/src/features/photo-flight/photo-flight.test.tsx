import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useListing } from '@uplink/api-client';
import type { ListingDetail } from '@uplink/contracts';
import { useState, type ReactNode } from 'react';
import { Pressable } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/reduce-motion';
import { mockScreen } from '@/lib/tests/navigation';
import { renderScreen } from '../search/tests/render';
import { landFlight, useFlightStore } from './flight-store';
import { PhotoFlight } from './photo-flight';
import { useEndFlight } from './use-land-photo';
import { useOpenHouse, type RowCell } from './use-open-house';

const mockPush = jest.fn();
let mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useNavigation: () => mockStack.navigation,
}));
jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: jest.fn(() => false) }));

const CODE = 'UPL-0002';

/** A view on the phone's screen, as far as measuring goes. */
const viewAt = (x: number): RowCell['ref'] => ({
  current: {
    measureInWindow: (onSuccess) => {
      onSuccess(x, 300, 112, 112);
    },
  },
});

type CardProps = {
  readonly x: number;
  /** The cell's left edge as measured, and where it really is. */
  readonly cell?: { readonly measuredX: number; readonly screenX: number };
};

const Card = ({ house, x, cell }: CardProps & { readonly house: ListingDetail }) => {
  const openHouse = useOpenHouse();
  const photoShift = useSharedValue(0);
  return (
    <Pressable
      testID="card"
      onPress={() => {
        openHouse(CODE, {
          photo: house.coverPhoto,
          corner: 16,
          frame: viewAt(x),
          cell: cell && { ref: viewAt(cell.measuredX), screenX: () => cell.screenX, photoShift },
        });
      }}
    />
  );
};

const App = ({ children, ...card }: CardProps & { readonly children?: ReactNode }) => {
  const { data } = useListing(CODE);
  return (
    <>
      {data && <Card house={data} {...card} />}
      {children}
      <PhotoFlight />
    </>
  );
};

const flying = () => screen.queryByTestId('photo-flight', { includeHiddenElements: true });

beforeEach(() => {
  mockPush.mockClear();
  mockStack = mockScreen();
  useFlightStore.setState({ flight: null });
  jest.mocked(useReduceMotion).mockReturnValue(false);
});

// Ends the wait for a second tap, whose timer would keep the test run open.
afterEach(() => {
  mockStack.cover();
});

it('flies the photo from the card and removes it once the page shows its own', async () => {
  await renderScreen(<App x={250} />);
  await fireEvent.press(await screen.findByTestId('card'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/house/[code]', params: { code: CODE } });
  expect(flying()).toBeTruthy();
  expect(useFlightStore.getState().flight?.from.x).toBe(250);
  await act(() => {
    landFlight('UPL-9999');
  });
  expect(useFlightStore.getState().flight?.hasLanded).toBe(false);
  await act(() => {
    landFlight(CODE);
  });
  await waitFor(
    () => {
      expect(flying()).toBeNull();
    },
    { timeout: 2000 },
  );
});

it('fades a photo that nothing took over, instead of cutting it off', async () => {
  await renderScreen(<App x={250} />);
  await screen.findByTestId('card');
  jest.useFakeTimers();
  try {
    await fireEvent.press(screen.getByTestId('card'));
    await act(() => {
      jest.advanceTimersByTime(4050);
    });
    expect(flying()).toBeTruthy();
    await act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(flying()).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it.each([
  ['the same card', false],
  ['the same card with Reduce Motion', true],
])(
  'opens the house once for two quick taps on %s, and again after coming back',
  async (_, isStill) => {
    jest.mocked(useReduceMotion).mockReturnValue(isStill);
    await renderScreen(<App x={250} />);
    const card = await screen.findByTestId('card');
    await fireEvent.press(card);
    await fireEvent.press(card);
    expect(mockPush).toHaveBeenCalledTimes(1);
    mockStack.cover();
    await fireEvent.press(card);
    expect(mockPush).toHaveBeenCalledTimes(1);
    mockStack.uncover();
    await fireEvent.press(card);
    expect(mockPush).toHaveBeenCalledTimes(2);
  },
);

it('takes the place on screen from the row, and only the place in the cell from measuring', async () => {
  await renderScreen(<App x={-690} cell={{ measuredX: -700, screenX: 40 }} />);
  await fireEvent.press(await screen.findByTestId('card'));
  expect(useFlightStore.getState().flight?.from.x).toBe(50);
});

it.each([
  ['Reduce Motion is on', true, 250],
  ['the card is off the screen', false, -900],
])('only opens the page when %s', async (_, isStill, x) => {
  jest.mocked(useReduceMotion).mockReturnValue(isStill);
  await renderScreen(<App x={x} />);
  await fireEvent.press(await screen.findByTestId('card'));
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(flying()).toBeNull();
});

const Page = () => {
  const [hasFailed, setHasFailed] = useState(false);
  useEndFlight(CODE, hasFailed);
  return (
    <Pressable
      testID="fail"
      onPress={() => {
        setHasFailed(true);
      }}
    />
  );
};

const House = () => {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <>
      {isOpen && <Page />}
      <Pressable
        testID="close"
        onPress={() => {
          setIsOpen(false);
        }}
      />
    </>
  );
};

it.each(['close', 'fail'])('leaves no photo behind after a %s', async (how) => {
  await renderScreen(
    <App x={250}>
      <House />
    </App>,
  );
  await fireEvent.press(await screen.findByTestId('card'));
  expect(flying()).toBeTruthy();
  await fireEvent.press(screen.getByTestId(how));
  expect(flying()).toBeNull();
});

it.each([
  [
    'a swipe back begins',
    () => {
      mockStack.startSwipeBack();
    },
  ],
  [
    'another screen covers the page',
    () => {
      mockStack.cover();
    },
  ],
])('leaves no photo behind when %s and the page stays mounted', async (_, leave) => {
  await renderScreen(
    <App x={250}>
      <House />
    </App>,
  );
  await fireEvent.press(await screen.findByTestId('card'));
  await act(() => {
    mockStack.startOpening();
  });
  expect(flying()).toBeTruthy();
  await act(leave);
  expect(screen.getByTestId('fail')).toBeTruthy();
  expect(flying()).toBeNull();
});
