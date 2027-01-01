import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import {
  createQueryClient,
  queryKeys,
  type UplinkApi,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { createSamples } from '@uplink/contracts/samples';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAppQueryClient } from '@/lib/app-config-copy';
import { storage } from '@/lib/storage';
import { withRealPublic } from '@/mocks/real-public';
import { ToastProvider } from '@/ui';
import { ContactSheet } from './screens/contact-sheet';

const mockRouter = {
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
const mockParams: { code?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
// The gesture library binds to a UI thread as soon as it loads, and tests have none.
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-network', () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const testClient = (client = createQueryClient()) => {
  client.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return client;
};

const show = (api: UplinkApi, locale: 'ckb' | 'ar' | 'en' = 'en', client = testClient()) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <UplinkApiProvider api={api} queryClient={client}>
        <I18nextProvider i18n={createTranslator(locale)}>
          <ToastProvider>
            <ContactSheet />
          </ToastProvider>
        </I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );

/** Our numbers load first; until then the buttons show a loader. */
const ready = (name: string) => screen.findByRole('button', { name, busy: false });

const send = async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
};

const fill = async (name: string, phone: string) => {
  await fireEvent.changeText(screen.getByTestId('callback-name'), name);
  await fireEvent.changeText(screen.getByLabelText('Mobile number'), phone);
};

beforeEach(() => {
  jest.clearAllMocks();
  storage.clearAll();
  mockParams.code = 'UPL-0001';
});

describe('ContactSheet', () => {
  it.each(['NETWORK', 'RATE_LIMITED', 'INTERNAL'] as const)(
    'calls and opens WhatsApp from the kept numbers after a cold start on %s',
    async (failure) => {
      storage.set('app-config', JSON.stringify(createSamples().appConfig));
      const client = testClient(createAppQueryClient());
      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      await show(createSampleApi({ failure }), 'en', client);
      await waitFor(() => {
        expect(client.getQueryState(queryKeys.public.appConfig())?.status).toBe('error');
      });
      await fireEvent.press(screen.getByRole('button', { name: 'Call us', busy: false }));
      expect(openURL).toHaveBeenLastCalledWith('tel:+9647500000100');
      await act(async () => {
        await Promise.resolve();
      });
      await fireEvent.press(screen.getByRole('button', { name: /WhatsApp/, busy: false }));
      expect(openURL.mock.calls.at(-1)?.[0]).toContain('https://wa.me/9647500000101');
      expect(screen.queryByTestId('contact-problem')).toBeNull();
    },
  );

  it('dials our number and opens WhatsApp with the code in the app language', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(createSampleApi(), 'ckb');
    await fireEvent.press(await ready('تەلەفۆنمان بۆ بکە'));
    expect(openURL).toHaveBeenCalledWith('tel:+9647500000100');
    await fireEvent.press(screen.getByText('لە واتسئاپ نامەمان بۆ بنێرە'));
    const url = new URL(openURL.mock.calls.at(-1)?.[0] ?? '');
    expect(url.host).toBe('wa.me');
    expect(url.searchParams.get('text')).toContain('UPL-0001');
    expect(url.searchParams.get('text')).toContain('سڵاو');
  });

  it('tells the customer our number when the dialer does not open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no dialer'));
    await show(createSampleApi());
    await fireEvent.press(await ready('Call us'));
    expect(await screen.findByText(/The call did not start/)).toBeTruthy();
  });

  it('sends a call-back request once, with Arabic digits turned into E.164', async () => {
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    await fill('Sara', '٠٧٥٠١٢٣٤٥٦٧');
    await fireEvent.press(screen.getByTestId('callback-time-evening'));
    await send();
    expect(await screen.findByText('We will call you')).toBeTruthy();
    expect(createLead).toHaveBeenCalledTimes(1);
    expect(createLead.mock.calls[0]?.[0]).toEqual({
      channel: 'callback',
      listingCode: 'UPL-0001',
      locale: 'en',
      name: 'Sara',
      phone: '+9647501234567',
      preferredTime: 'evening',
    });
  });

  it.each(['UPL-0001', 'UPL-0999'])(
    'never says that a request for %s was sent while the API cannot take it',
    async (code) => {
      mockParams.code = code;
      const sample = createSampleApi();
      await show(withRealPublic(sample, sample.public));
      await fill('Sara', '07501234567');
      await send();
      expect((await screen.findByTestId('callback-error')).props.children).toBe(
        'Please try again.',
      );
      expect(screen.queryByText('We will call you')).toBeNull();
      expect(await ready('Call us')).toBeTruthy();
      expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeTruthy();
    },
  );

  it('asks for the missing answers before sending', async () => {
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    await send();
    expect(screen.getByText('Please write your name.')).toBeTruthy();
    expect(screen.getByText('Please write your number.')).toBeTruthy();
    expect(createLead).not.toHaveBeenCalled();
  });

  it('shows the error by its code and reuses the key on try again', async () => {
    const api = createSampleApi({ failure: 'RATE_LIMITED' });
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    await fill('Sara', '07501234567');
    await send();
    expect(await screen.findByText(/Too many tries/)).toBeTruthy();
    api.controls.setFailure(null);
    await send();
    expect(await screen.findByText('We will call you')).toBeTruthy();
    const keys = createLead.mock.calls.map(([, options]) => options.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('records a tap as a lead without contact details, once for a double tap', async () => {
    let opened: () => void = () => undefined;
    jest.spyOn(Linking, 'openURL').mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          opened = resolve;
        }),
    );
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    const call = await ready('Call us');
    await fireEvent.press(call);
    await fireEvent.press(call);
    await act(() => {
      opened();
    });
    expect(createLead).toHaveBeenCalledTimes(1);
    expect(createLead.mock.calls[0]?.[0]).toEqual({
      channel: 'call',
      listingCode: 'UPL-0001',
      locale: 'en',
    });
  });

  it('records nothing when the dialer does not open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no dialer'));
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    await fireEvent.press(await ready('Call us'));
    await screen.findByTestId('contact-problem');
    expect(createLead).not.toHaveBeenCalled();
  });

  it.each([
    ['goes back', true],
    ['goes Home when a link opened the sheet with nothing behind it', false],
  ])('%s after "Done"', async (_, canGoBack) => {
    mockRouter.canGoBack.mockReturnValueOnce(canGoBack);
    await show(createSampleApi());
    await fill('Sara', '0750 123 4567');
    await send();
    await fireEvent.press(await screen.findByText('Done'));
    expect(mockRouter.back).toHaveBeenCalledTimes(canGoBack ? 1 : 0);
    expect(mockRouter.replace.mock.calls).toEqual(canGoBack ? [] : [['/']]);
  });

  it('does not send a number we cannot call', async () => {
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    await show(api);
    await fill('Sara', '0750');
    await send();
    expect(createLead).not.toHaveBeenCalled();
    expect(screen.queryByText('We will call you')).toBeNull();
  });

  it('has no call-back form without a house, records no tap and shows no owner', async () => {
    delete mockParams.code;
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const api = createSampleApi();
    const createLead = jest.spyOn(api.public, 'createLead');
    const { toJSON } = await show(api);
    await fireEvent.press(await ready('Call us'));
    expect(createLead).not.toHaveBeenCalled();
    expect(screen.queryByTestId('callback-form')).toBeNull();
    const staff = await api.staff.listListings({}, { limit: 50 });
    const page = JSON.stringify(toJSON());
    const owners = staff.items.flatMap(({ owner }) => (owner ? [owner.name] : []));
    expect(owners).toHaveLength(staff.items.length);
    for (const name of owners) expect(page).not.toContain(name);
  });
});
