import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { storage } from '@/lib/storage';
import { SavedScreen } from './screens/saved-screen';
import { mockScreen } from '@/lib/tests/navigation';

const mockRouter = { push: jest.fn(), navigate: jest.fn() };

const mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockStack.navigation,
}));
jest.mock('expo-network', () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
}));
// The gesture library binds to a UI thread as soon as it loads, and tests have none.
jest.mock('react-native-gesture-handler', () => ({}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const testClient = () => {
  const client = createQueryClient();
  client.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } });
  return client;
};

const save = (...codes: string[]) => {
  storage.set(
    'saved-houses',
    JSON.stringify(codes.map((code) => ({ code, savedAt: '2026-12-22T10:00:00Z' }))),
  );
};

const show = (api = createSampleApi(), client = testClient()) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <UplinkApiProvider api={api} queryClient={client}>
        <I18nextProvider i18n={createTranslator('en')}>
          <SavedScreen />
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
});

describe('SavedScreen', () => {
  it('shows the empty state with a way to Home', async () => {
    await show();
    expect(screen.getByText('No saved houses yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Browse houses'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/');
  });

  it('lists saved houses, opens one and removes one', async () => {
    save('UPL-0001', 'UPL-0008');
    await show();
    const hearts = await screen.findAllByLabelText('Remove from saved');
    expect(hearts).toHaveLength(2);
    expect(screen.getByText('Sold')).toBeTruthy();
    const [first] = hearts;
    if (!first) throw new Error('The first saved house has a heart');
    await fireEvent.press(first);
    expect(storage.getString('saved-houses')).not.toContain('UPL-0001');
  });

  it('keeps showing a loaded house when reading it again fails', async () => {
    save('UPL-0001');
    const api = createSampleApi();
    const client = testClient();
    await show(api, client);
    await screen.findByLabelText('Remove from saved');
    api.controls.setFailure('NETWORK');
    await readAgain(client);
    expect(screen.queryByText('This house did not load.')).toBeNull();
    expect(screen.getByLabelText('Remove from saved')).toBeTruthy();
  });

  it('keeps a house that is gone, with a way to remove it', async () => {
    save('UPL-9999');
    await show();
    expect(await screen.findByText('This house is no longer listed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Remove'));
    expect(screen.getByText('No saved houses yet')).toBeTruthy();
  });

  it('offers a retry for a house that did not load', async () => {
    save('UPL-0001');
    const api = createSampleApi({ failure: 'INTERNAL' });
    await show(api);
    expect(await screen.findByText('This house did not load.')).toBeTruthy();
    api.controls.setFailure(null);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByLabelText('Remove from saved')).toBeTruthy();
  });
});
