import { act, render, screen } from '@testing-library/react-native';
import { focusManager, onlineManager, UplinkApiProvider, useAppConfig } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { NetworkState } from 'expo-network';
import { AppState, type AppStateStatus, Text } from 'react-native';
import { createAppQueryClient } from './app-config-copy';
import { refreshWithThePhone } from './refresh-with-the-phone';
import { storage } from './storage';

type Listener = (state: NetworkState) => void;
const mockNetwork: { tell?: Listener; atStart: () => Promise<NetworkState> } = {
  atStart: () => Promise.resolve({}),
};
jest.mock('expo-network', () => ({
  addNetworkStateListener: (listener: Listener) => {
    mockNetwork.tell = listener;
    return { remove: jest.fn() };
  },
  getNetworkStateAsync: () => mockNetwork.atStart(),
}));

const ONLINE: NetworkState = { isConnected: true, isInternetReachable: true };
const OFFLINE: NetworkState = { isConnected: false, isInternetReachable: false };
const LONG_AWAY_MS = 2 * 60_000;

const Status = () => {
  const { status, data } = useAppConfig();
  return <Text>{data ? 'loaded' : status}</Text>;
};

let tellAppState: (state: AppStateStatus) => void;
let client: ReturnType<typeof createAppQueryClient>;

const moment = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });
const start = () => {
  refreshWithThePhone();
  return moment();
};
const phoneIs = async (state: NetworkState) => {
  await act(() => {
    mockNetwork.tell?.(state);
  });
  await moment();
};
const appIs = async (state: AppStateStatus) => {
  await act(() => {
    tellAppState(state);
  });
  await moment();
};
const showStatus = async () => {
  const api = createSampleApi();
  const read = jest.spyOn(api.public, 'getAppConfig');
  await render(
    <UplinkApiProvider api={api} queryClient={client}>
      <Status />
    </UplinkApiProvider>,
  );
  await moment();
  return { api, read };
};

beforeEach(() => {
  jest.useFakeTimers();
  storage.clearAll();
  mockNetwork.atStart = () => Promise.resolve(ONLINE);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    if (type === 'change') tellAppState = listener;
    return { remove: jest.fn() };
  });
  client = createAppQueryClient();
});

afterEach(() => {
  client.clear();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('reads old data again when the app comes back, and leaves fresh data alone', async () => {
  await start();
  const { read } = await showStatus();
  expect(read).toHaveBeenCalledTimes(1);
  await appIs('background');
  await appIs('active');
  expect(read).toHaveBeenCalledTimes(1);
  await appIs('background');
  await jest.advanceTimersByTimeAsync(LONG_AWAY_MS);
  await appIs('active');
  expect(read).toHaveBeenCalledTimes(2);
});

it('loads a screen that failed offline once the internet is back', async () => {
  await start();
  await phoneIs(OFFLINE);
  const api = createSampleApi({ failure: 'NETWORK' });
  await render(
    <UplinkApiProvider api={api} queryClient={client}>
      <Status />
    </UplinkApiProvider>,
  );
  await moment();
  // The error with its "Try again" at once: no loader that waits or tries again for nothing.
  expect(screen.getByText('error')).toBeTruthy();
  api.controls.setFailure(null);
  await phoneIs({ isConnected: true, isInternetReachable: false });
  expect(screen.getByText('error')).toBeTruthy();
  await phoneIs(ONLINE);
  expect(screen.getByText('loaded')).toBeTruthy();
});

it('still tries again by itself while the phone counts as online', async () => {
  await start();
  const api = createSampleApi({ failure: 'NETWORK' });
  await render(
    <UplinkApiProvider api={api} queryClient={client}>
      <Status />
    </UplinkApiProvider>,
  );
  await moment();
  expect(screen.getByText('pending')).toBeTruthy();
  api.controls.setFailure(null);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1_500);
  });
  expect(screen.getByText('loaded')).toBeTruthy();
});

it('knows when the app started with no internet', async () => {
  mockNetwork.atStart = () => Promise.resolve(OFFLINE);
  await start();
  expect(onlineManager.isOnline()).toBe(false);
});

it('believes the listener over a slower first answer', async () => {
  let answer: (state: NetworkState) => void = () => undefined;
  mockNetwork.atStart = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  await start();
  await phoneIs(ONLINE);
  answer(OFFLINE);
  await moment();
  expect(onlineManager.isOnline()).toBe(true);
});

it.each([
  ['says nothing', () => Promise.resolve({})],
  ['cannot say', () => Promise.reject(new Error('unavailable'))],
])('counts as online when the phone %s', async (_, atStart) => {
  mockNetwork.atStart = atStart;
  await start();
  expect(onlineManager.isOnline()).toBe(true);
});
