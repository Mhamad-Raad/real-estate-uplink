import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { createTranslator } from '@uplink/i18n/messages';
import { setStringAsync } from 'expo-clipboard';
import { useEffect as mockUseEffect } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { haptics } from '@/lib/haptics';
import { useReduceMotion } from '@/lib/reduce-motion';
import { storage } from '@/lib/storage';
import { mockScreen } from '@/lib/tests/navigation';
import { ToastProvider } from '@/ui';
import { startFlight, useFlightStore } from '../photo-flight/flight-store';
import { HouseScreen } from './screens/house-screen';

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
const mockParams: { code: string } = { code: 'UPL-0002' };

let mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockStack.navigation,
  useFocusEffect: (effect: () => void) => {
    mockUseEffect(() => {
      effect();
      return mockStack.navigation.addListener('focus', effect);
    }, [effect]);
  },
}));
jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: jest.fn(() => false) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
// The gesture library binds to a UI thread as soon as it loads, and tests have none.
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-network', () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: ({ children }: { readonly children: unknown }) => children,
  Camera: () => null,
  GeoJSONSource: ({ children }: { readonly children: unknown }) => children,
  Layer: () => null,
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const plain = (text: unknown) => String(text).replace(/[\u2066-\u2069]/g, '');

/** No retries and no cleanup timers, so failures show at once and Jest can exit. */
const testClient = () => {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return client;
};

const show = (api: SampleApi, locale: 'ckb' | 'ar' | 'en' = 'en', client = testClient()) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <UplinkApiProvider api={api} queryClient={client}>
        <I18nextProvider i18n={createTranslator(locale)}>
          <ToastProvider>
            <HouseScreen />
          </ToastProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );

/** Reads everything again and lets the screen take the answer, which arrives a tick later. */
const readAgain = (client: ReturnType<typeof testClient>) =>
  act(async () => {
    await client.refetchQueries();
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  });

beforeEach(() => {
  storage.clearAll();
  jest.clearAllMocks();
  jest.mocked(useReduceMotion).mockReturnValue(false);
  mockStack = mockScreen();
  mockParams.code = 'UPL-0002';
});

const door = () => screen.queryByTestId('tour-door', { includeHiddenElements: true });

/** Longer than the door takes to open. */
const waitForDoor = () =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 600);
    });
  });

describe('HouseScreen', () => {
  it('opens the door before the tour, once, and goes straight in with Reduce Motion', async () => {
    const view = await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    expect(screen.getByTestId('tour-door', { includeHiddenElements: true })).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
    });
    await view.unmount();

    jest.clearAllMocks();
    jest.mocked(useReduceMotion).mockReturnValue(true);
    await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    expect(screen.queryByTestId('tour-door', { includeHiddenElements: true })).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('takes over the photo that flew in from the card', async () => {
    const photo = (await createSampleApi().public.getListing('UPL-0002')).coverPhoto;
    startFlight({
      code: 'UPL-0002',
      photo,
      corner: 16,
      from: { x: 20, y: 300, width: 112, height: 112 },
    });
    await show(createSampleApi());
    await screen.findByTestId('house-page');
    await waitFor(() => {
      expect(useFlightStore.getState().flight?.hasLanded).toBe(true);
    });
  });

  it('never opens the tour once the visitor went back', async () => {
    const view = await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    await view.unmount();
    await waitForDoor();
    expect(mockRouter.push).not.toHaveBeenCalled();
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
  ])('closes the door and stays out of the tour when %s', async (_, leave) => {
    await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    await act(leave);
    expect(door()).toBeNull();
    await waitForDoor();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('does not open the tour over another screen', async () => {
    await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    mockStack.loseFront();
    await waitForDoor();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(door()).toBeNull();
  });

  it('keeps the door under the tour while that fades in, until the visitor is back', async () => {
    await show(createSampleApi());
    await fireEvent.press(await screen.findByTestId('walk-inside'));
    await waitForDoor();
    await act(() => {
      mockStack.cover();
      mockStack.startSwipeBack();
    });
    expect(door()).toBeTruthy();
    await act(() => {
      mockStack.uncover();
    });
    expect(door()).toBeNull();
    await fireEvent.press(screen.getByTestId('walk-inside'));
    expect(door()).toBeTruthy();
  });

  it.each([false, true])('answers two quick taps once (Reduce Motion: %s)', async (isStill) => {
    jest.mocked(useReduceMotion).mockReturnValue(isStill);
    const vibrate = jest.spyOn(haptics, 'light');
    await show(createSampleApi());
    const button = await screen.findByTestId('walk-inside');
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitForDoor();
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('shows a skeleton, then the house with prices, plan, facts and the contact bar', async () => {
    await show(createSampleApi({ latencyMs: 20 }));
    expect(screen.getByTestId('house-loading')).toBeTruthy();
    expect(await screen.findByTestId('house-page')).toBeTruthy();
    expect(screen.getByText('Sample')).toBeTruthy();
    expect(screen.getByTestId('walk-inside')).toBeTruthy();
    expect(screen.getByText('Installment plan')).toBeTruthy();
    expect(screen.getByText('Down payment')).toBeTruthy();
    expect(screen.getByText('About the house')).toBeTruthy();
    expect(plain(screen.getByTestId('listing-code').props.accessibilityLabel)).toBe(
      'Code UPL-0002',
    );
    expect(screen.getByTestId('contact-bar')).toBeTruthy();
    expect(await screen.findByText('Similar houses')).toBeTruthy();
  });

  it('never shows the owner or internal notes', async () => {
    const api = createSampleApi();
    const { toJSON } = await show(api);
    await screen.findByTestId('house-page');
    const staff = await api.staff.listListings({}, { limit: 50 });
    const house = staff.items.find(({ code }) => code === 'UPL-0002');
    if (!house?.owner) throw new Error('The sample house exists, with its owner');
    const page = JSON.stringify(toJSON());
    expect(page).not.toContain(house.owner.name);
    expect(page).not.toContain(house.owner.phone.slice(4));
    if (house.internalNotes !== undefined) expect(page).not.toContain(house.internalNotes);
  });

  it('copies the code and opens the tour, the sheet and the dialer', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(createSampleApi());
    await screen.findByTestId('house-page');
    await fireEvent.press(screen.getByTestId('listing-code'));
    expect(setStringAsync).toHaveBeenCalledWith('UPL-0002');
    expect(await screen.findByText('Code copied')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('walk-inside'));
    await waitFor(() => {
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/house/[code]/tour',
        params: { code: 'UPL-0002' },
      });
    });
    await fireEvent.press(screen.getByTestId('contact-bar-more'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/contact',
      params: { code: 'UPL-0002' },
    });
    await fireEvent.press(screen.getByTestId('contact-bar-call'));
    expect(openURL).toHaveBeenCalledWith('tel:+9647500000100');
    await fireEvent.press(screen.getByTestId('contact-bar-whatsapp'));
    const chat = openURL.mock.calls.at(-1)?.[0] ?? '';
    expect(chat.startsWith('https://wa.me/9647500000101?text=')).toBe(true);
    expect(decodeURIComponent(chat)).toContain('UPL-0002');
  });

  it('saves and unsaves the house', async () => {
    await show(createSampleApi());
    await screen.findByTestId('house-page');
    await fireEvent.press(screen.getByTestId('house-save'));
    expect(storage.getString('saved-houses')).toContain('UPL-0002');
    expect(screen.getByLabelText('Remove from saved')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('house-save'));
    expect(storage.getString('saved-houses')).not.toContain('UPL-0002');
  });

  it('marks a sold house and shows no tour button without a tour', async () => {
    mockParams.code = 'UPL-0008';
    await show(createSampleApi());
    await screen.findByTestId('house-page');
    expect(screen.getAllByText('Sold').length).toBeGreaterThan(0);
    expect(screen.getByTestId('status-note')).toBeTruthy();
    expect(screen.queryByTestId('walk-inside')).toBeNull();
  });

  it('explains a hidden location', async () => {
    mockParams.code = 'UPL-0005';
    await show(createSampleApi());
    await screen.findByTestId('house-page');
    expect(screen.getByText(/This is the area, not the exact place/)).toBeTruthy();
  });

  it('says a house is not found for an unknown or broken code', async () => {
    mockParams.code = 'UPL-9999';
    await show(createSampleApi());
    expect(await screen.findByText('We could not find this house')).toBeTruthy();
    mockParams.code = 'nonsense';
    await show(createSampleApi());
    expect(screen.getByText('We could not find this house')).toBeTruthy();
  });

  it('offers a retry when loading fails, and recovers', async () => {
    const api = createSampleApi({ failure: 'INTERNAL' });
    await show(api);
    const retry = await screen.findByText('Try again');
    api.controls.setFailure(null);
    await fireEvent.press(retry);
    expect(await screen.findByTestId('house-page')).toBeTruthy();
  });

  it('keeps the loaded house when reading it again fails', async () => {
    const api = createSampleApi();
    const client = testClient();
    await show(api, 'en', client);
    await screen.findByTestId('house-page');
    api.controls.setFailure('NETWORK');
    await readAgain(client);
    expect(screen.getByTestId('house-page')).toBeTruthy();
  });

  it('shows the Kurdish page', async () => {
    await show(createSampleApi(), 'ckb');
    await screen.findByTestId('house-page');
    expect(screen.getByText('پلانی قیست')).toBeTruthy();
    expect(screen.getByText('نموونە')).toBeTruthy();
  });
});
