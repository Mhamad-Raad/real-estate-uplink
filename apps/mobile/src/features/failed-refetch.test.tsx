import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH, sampleAreaId } from '@uplink/contracts/samples';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// First, as the mocks below need it as soon as the kit loads.
import {
  MockCityMap,
  mockGestures,
  mockNetworkModule,
  mockRouterCalls,
} from './search/tests/mocks';
import { storage } from '@/lib/storage';
import { mockScreen } from '@/lib/tests/navigation';
import { ToastProvider } from '@/ui';
import { ContactSheet } from './contact/screens/contact-sheet';
import { HomeScreen } from './home/screens/home-screen';
import { HouseScreen } from './listing/screens/house-screen';
import { CityScreen } from './onboarding/screens/city-screen';
import { CitySheet } from './onboarding/screens/city-sheet';
import { useSaved } from './saved';
import { SavedScreen } from './saved/screens/saved-screen';
import { useFilterStore } from './search/filter-store';
import { EMPTY_FILTERS } from './search/filters';
import { ResultsScreen } from './search/screens/results-screen';
import { SearchSheet } from './search/screens/search-sheet';
import { AreaPicker } from './submit/form/area-picker';
import { CityChoice } from './submit/form/city-choice';
import { TourScreen } from './tour/screens/tour-screen';

const HOUSE = 'UPL-0002';

const mockRouter = mockRouterCalls();
const mockStack = mockScreen();
const mockParams = { code: '' };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockStack.navigation,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-gesture-handler', () => mockGestures());
jest.mock('expo-network', () => mockNetworkModule());
jest.mock('expo-location', () => ({ Accuracy: { Lowest: 1 } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/features/map', () => ({ CityMap: MockCityMap }));
jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: () => null,
  Camera: () => null,
  GeoJSONSource: () => null,
  Layer: () => null,
}));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock(
  '@uplink/tour-viewer/webview-html',
  () => ({ default: '<html></html>', allowsLocalMedia: false }),
  { virtual: true },
);

const slemani = sampleAreaId('slemani');
const nothing = () => undefined;

type Case = {
  readonly element: ReactElement;
  /** What the visitor does before the internet goes, such as opening a list. */
  readonly open?: () => Promise<unknown>;
};

/** The saved tab, with one house in it. */
const SavedWithHouse = () => {
  const { isSaved, toggle } = useSaved();
  if (!isSaved(HOUSE)) toggle(HOUSE);
  return <SavedScreen />;
};

const showMap = () => {
  useFilterStore.setState({ view: 'map' });
};

/** Every screen, and every sheet inside one, that reads from the API. Add new ones here. */
const SCREENS: Record<string, () => Case> = {
  home: () => ({ element: <HomeScreen /> }),
  'results list': () => ({ element: <ResultsScreen /> }),
  'results map': () => {
    showMap();
    return { element: <ResultsScreen /> };
  },
  "a pin's card": () => {
    showMap();
    return {
      element: <ResultsScreen />,
      open: async () => {
        const [pin] = await screen.findAllByTestId(/^pin-/);
        if (pin) await fireEvent.press(pin);
        await screen.findByLabelText(/Save this house/);
      },
    };
  },
  'search sheet': () => ({ element: <SearchSheet /> }),
  house: () => ({ element: <HouseScreen /> }),
  tour: () => ({ element: <TourScreen /> }),
  saved: () => ({ element: <SavedWithHouse /> }),
  'contact sheet': () => ({ element: <ContactSheet /> }),
  'city step': () => ({ element: <CityScreen /> }),
  'city sheet': () => ({ element: <CitySheet /> }),
  'city of a new house': () => ({ element: <CityChoice cityId={null} onChange={nothing} /> }),
  'area of a new house': () => ({
    element: <AreaPicker cityId={slemani} areaId={null} onChange={nothing} />,
    open: async () => {
      await fireEvent.press(await screen.findByTestId('submit-area'));
      await screen.findByText('Sarchnar');
    },
  }),
};

/** Every word on screen, and every word a screen reader says, in order. */
const words = (node: unknown): string[] => {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(words);
  if (typeof node !== 'object' || node === null) return [];
  const { props, children } = node as {
    readonly props?: { readonly accessibilityLabel?: unknown };
    readonly children?: unknown;
  };
  return [...words(props?.accessibilityLabel), ...words(children)];
};

/** Loading a screen's modules and data can take seconds on a busy machine. */
const SLOW_MACHINE_MS = 15_000;

const clients: ReturnType<typeof createQueryClient>[] = [];

/** Shows a screen with its data loaded; `failRefetch` is coming back to the app with no internet. */
const showLoaded = async ({ element, open }: Case) => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  clients.push(client);
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}
    >
      <UplinkApiProvider api={api} queryClient={client}>
        <I18nextProvider i18n={createTranslator('en')}>
          <ToastProvider>{element}</ToastProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );
  await open?.();
  const queries = () => client.getQueryCache().getAll();
  const moment = () =>
    act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });
  // A slow machine can have the answer before the screen shows it or asks for the next one.
  const isSettled = () =>
    screen.queryAllByLabelText('Loading').length === 0 &&
    queries().length > 0 &&
    queries().every(({ state }) => state.status === 'success' && state.fetchStatus === 'idle');
  // One answer can start another read (the city, then its houses), so it must stay settled.
  do {
    await waitFor(
      () => {
        expect(isSettled()).toBe(true);
      },
      { timeout: SLOW_MACHINE_MS },
    );
    await moment();
  } while (!isSettled());
  const failRefetch = async () => {
    api.controls.setFailure('NETWORK');
    await act(() => client.invalidateQueries());
    await moment();
    expect(queries().some(({ state }) => state.status === 'error')).toBe(true);
  };
  return { failRefetch };
};

beforeEach(() => {
  storage.clearAll();
  storage.set('cityId', slemani);
  mockParams.code = HOUSE;
  useFilterStore.setState({ filters: EMPTY_FILTERS, cityId: null, view: 'list' });
});

// A query cache keeps timers for minutes, which would keep the test run open.
afterEach(() => {
  clients.splice(0).forEach((client) => {
    client.clear();
  });
});

describe('a refresh that fails after the first load', () => {
  it.each(Object.entries(SCREENS))(
    'keeps the content of: %s',
    async (_name, caseOf) => {
      const { failRefetch } = await showLoaded(caseOf());
      const before = words(screen.toJSON());
      expect(before.length).toBeGreaterThan(0);
      await failRefetch();
      expect(screen.queryByText('Try again')).toBeNull();
      expect(words(screen.toJSON())).toEqual(before);
    },
    2 * SLOW_MACHINE_MS,
  );
});
