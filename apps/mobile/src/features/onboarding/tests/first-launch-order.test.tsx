import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { AppConfig } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import * as nativeIntent from '../../../../app/+native-intent';
import RootLayout from '../../../../app/_layout';
import { storage } from '@/lib/storage';
import { sampleApi } from '@/mocks';
import { markIntroSeen } from '../first-launch';
import { takeHouseLink } from '../house-link';
import { CityScreen } from '../screens/city-screen';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { readonly children: ReactNode }) => children,
}));
jest.mock('expo-location', () => ({ Accuracy: { Lowest: 1 } }));
const mockBuild = { version: '0.1.0' };
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockBuild;
    },
  },
}));

const stub = (name: string) => () => <Text>{name}</Text>;
const blank = () => null;
/** Every other route the root stack names, so it finds them all. */
const OTHER_ROUTES = [
  'search',
  'results',
  'house/[code]/index',
  'house/[code]/tour',
  'contact',
  'submission/[reference]',
  'about',
  'privacy',
  'terms',
  '+not-found',
  'kit/index',
  'kit/glass',
  'kit/sheet',
  'kit/tour',
  'kit/map',
];
const routes = {
  ...Object.fromEntries(OTHER_ROUTES.map((name) => [name, blank])),
  _layout: RootLayout,
  language: stub('language screen'),
  intro: stub('intro screen'),
  city: CityScreen,
  'city-sheet': stub('city sheet'),
  '(tabs)/index': stub('home screen'),
  'update-required': stub('update screen'),
};

const LATENCY_MS = 300;
const keepCopy = (changes: Partial<AppConfig> = {}) => {
  storage.set('app-config', JSON.stringify({ ...createSamples().appConfig, ...changes }));
};
const everyVersion = { ios: '0.0.1', android: '0.0.1' };
const finishFirstLaunch = () => {
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('cityId', 'any-city');
};

beforeEach(() => {
  storage.clearAll();
  sampleApi.controls.setFailure(null);
  sampleApi.controls.setLatency(LATENCY_MS);
  mockBuild.version = '0.1.0';
});

it('opens language, the intro, the city, then Home, each once', async () => {
  await renderRouter(routes);
  expect(screen).toHavePathname('/language');
  await act(() => {
    storage.set('locale', 'en');
  });
  expect(screen).toHavePathname('/intro');
  await act(() => {
    markIntroSeen();
  });
  expect(screen).toHavePathname('/city');
  await fireEvent.press(await screen.findByText('Slemani'));
  expect(await screen.findByText('home screen')).toBeTruthy();
  expect(screen).toHavePathname('/');
});

it('keeps finished first-launch steps closed to links', async () => {
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('cityId', 'any-city');
  await renderRouter(routes, { initialUrl: '/intro' });
  expect(screen).toHavePathname('/');
});

it.each(['/house/UPL-0002', '/house/UPL-0002/tour'])(
  'opens %s from a link once the first launch is finished',
  async (house) => {
    storage.set('locale', 'en');
    await renderRouter({ ...routes, '+native-intent': nativeIntent }, { initialUrl: house });
    expect(screen).toHavePathname('/intro');
    await act(() => {
      markIntroSeen();
    });
    await fireEvent.press(await screen.findByText('Slemani'));
    await waitFor(() => {
      expect(screen).toHavePathname(house);
    });
    expect(takeHouseLink()).toBeNull();
  },
);

it('sends a city change opened by a link with nothing behind it back to Home', async () => {
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('cityId', 'any-city');
  await renderRouter(routes, { initialUrl: '/city' });
  await fireEvent.press(await screen.findByText('Erbil'));
  expect(await screen.findByText('home screen')).toBeTruthy();
});

it('shows only the update screen to a build below the minimum', async () => {
  mockBuild.version = '0.0.9';
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('cityId', 'any-city');
  await renderRouter(routes);
  expect(await screen.findByText('update screen')).toBeTruthy();
  expect(screen).toHavePathname('/update-required');
});

it('opens on the kept config while the server is slow, then obeys a fresh "update required"', async () => {
  mockBuild.version = '0.0.9';
  finishFirstLaunch();
  keepCopy({ minSupportedVersion: everyVersion });
  sampleApi.controls.setLatency(700);
  await renderRouter(routes);
  expect(screen.getByText('home screen')).toBeTruthy();
  expect(await screen.findByText('update screen', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen).toHavePathname('/update-required');
});

it('stays on "update required" offline once the app was told', async () => {
  mockBuild.version = '0.0.9';
  finishFirstLaunch();
  keepCopy();
  sampleApi.controls.setFailure('NETWORK');
  await renderRouter(routes);
  expect(screen).toHavePathname('/update-required');
});

it('lets an updated app in although its copy is from before the update', async () => {
  finishFirstLaunch();
  keepCopy();
  sampleApi.controls.setFailure('SERVER_BUSY');
  await renderRouter(routes);
  expect(screen).toHavePathname('/');
});

it.each(['NETWORK', 'RATE_LIMITED', 'INTERNAL'] as const)(
  'lists the cities from the kept config on %s',
  async (failure) => {
    storage.set('locale', 'en');
    storage.set('introSeen', true);
    keepCopy();
    sampleApi.controls.setFailure(failure);
    await renderRouter(routes);
    expect(screen).toHavePathname('/city');
    expect(screen.getByText('Slemani')).toBeTruthy();
  },
);

it('opens as on a first launch when the copy is broken', async () => {
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('app-config', '{"contact":');
  await renderRouter(routes);
  expect(screen).toHavePathname('/city');
  expect(await screen.findByText('Slemani')).toBeTruthy();
});

it('obeys an API that refuses this build, whatever the copy says', async () => {
  finishFirstLaunch();
  keepCopy({ minSupportedVersion: everyVersion });
  sampleApi.controls.setFailure('UPDATE_REQUIRED');
  await renderRouter(routes);
  expect(await screen.findByText('update screen')).toBeTruthy();
});
