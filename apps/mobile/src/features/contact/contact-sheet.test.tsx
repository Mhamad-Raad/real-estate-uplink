import { fireEvent, render, screen } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { ContactSheet } from './screens/contact-sheet';

const mockRouter = { back: jest.fn() };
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

const testClient = () => {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  });
  return client;
};

const show = (api: SampleApi, locale: 'ckb' | 'ar' | 'en' = 'en') =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <UplinkApiProvider api={api} queryClient={testClient()}>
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
  await fireEvent.press(screen.getByRole('button', { name: 'Call me back' }));
};

const fill = async (name: string, phone: string) => {
  await fireEvent.changeText(screen.getByTestId('callback-name'), name);
  await fireEvent.changeText(screen.getByLabelText('Mobile number'), phone);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.code = 'UPL-0001';
});

describe('ContactSheet', () => {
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

  it('has no call-back form without a house, and never shows an owner', async () => {
    delete mockParams.code;
    const { toJSON } = await show(createSampleApi());
    expect(await ready('Call us')).toBeTruthy();
    expect(screen.queryByTestId('callback-form')).toBeNull();
    expect(JSON.stringify(toJSON())).not.toMatch(/owner name|ownerName/i);
  });
});
