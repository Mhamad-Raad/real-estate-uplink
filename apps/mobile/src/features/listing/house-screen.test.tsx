import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { createTranslator } from '@uplink/i18n/messages';
import { setStringAsync } from 'expo-clipboard';
import { I18nextProvider } from 'react-i18next';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { storage } from '@/lib/storage';
import { ToastProvider } from '@/ui';
import { HouseScreen } from './screens/house-screen';

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  canGoBack: () => true,
};
const mockParams: { code: string } = { code: 'UPL-0002' };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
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
  mockParams.code = 'UPL-0002';
});

describe('HouseScreen', () => {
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
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/house/[code]/tour',
      params: { code: 'UPL-0002' },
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
