import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { router, Slot } from 'expo-router';
import type { AppConfig } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import * as notFound from '../../../../app/+not-found';
import * as nativeIntent from '../../../../app/+native-intent';
import * as rootLayout from '../../../../app/_layout';
import { ContactSheet } from '@/features/contact';
import { HouseScreen } from '@/features/listing';
import { PrivacyScreen } from '@/features/settings';
import { TourScreen } from '@/features/tour';
import { storage } from '@/lib/storage';
import { sampleApi } from '@/mocks';
import { markIntroSeen } from '../first-launch';
import { CityScreen } from '../screens/city-screen';
import { CitySheet } from '../screens/city-sheet';

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { readonly children: ReactNode }) => children,
}));
jest.mock('@maplibre/maplibre-react-native', () => ({}));
jest.mock('expo-location', () => ({ Accuracy: { Lowest: 1 } }));
jest.mock('@uplink/tour-viewer/webview-html', () => ({ default: '', allowsLocalMedia: false }), {
  virtual: true,
});
jest.mock('react-native-webview', () => ({ WebView: () => null }));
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
/** Every route the root stack names, on the real root layout. */
const routes = {
  _layout: rootLayout,
  '+native-intent': nativeIntent,
  '+not-found': notFound,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/index': stub('home screen'),
  language: stub('language screen'),
  intro: stub('intro screen'),
  city: CityScreen,
  'city-sheet': CitySheet,
  contact: ContactSheet,
  search: stub('search sheet'),
  results: stub('results screen'),
  'house/[code]/index': stub('house screen'),
  'house/[code]/tour': TourScreen,
  'submission/[reference]': stub('submission screen'),
  about: stub('about screen'),
  privacy: PrivacyScreen,
  terms: stub('terms screen'),
  'kit/index': stub('kit screen'),
  'kit/glass': stub('glass screen'),
  'kit/sheet': stub('kit sheet'),
  'kit/tour': stub('kit tour'),
  'kit/map': stub('kit map'),
  'update-required': stub('update screen'),
};

const open = (initialUrl: string) => renderRouter(routes, { initialUrl });
const back = () =>
  act(() => {
    router.back();
  });
const finishFirstLaunch = () => {
  storage.set('locale', 'en');
  storage.set('introSeen', true);
  storage.set('cityId', 'any-city');
};
const keepCopy = (changes: Partial<AppConfig> = {}) => {
  storage.set('app-config', JSON.stringify({ ...createSamples().appConfig, ...changes }));
};

beforeEach(() => {
  storage.clearAll();
  sampleApi.controls.setFailure(null);
  sampleApi.controls.setLatency(0);
  mockBuild.version = '0.1.0';
});

describe('a link that starts the app', () => {
  it.each([
    '/contact?code=UPL-0002',
    '/search',
    '/city-sheet',
    '/kit/sheet',
    '/house/UPL-0002',
    '/privacy',
  ])('has Home behind %s', async (url) => {
    finishFirstLaunch();
    await open(url);
    expect(screen).toHavePathname(url.replace(/\?.*/, ''));
    expect(router.canGoBack()).toBe(true);
    await back();
    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('opens Home itself only once', async () => {
    finishFirstLaunch();
    await open('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('leaves the city sheet to Home once a city is chosen', async () => {
    finishFirstLaunch();
    await open('/city-sheet');
    await fireEvent.press(await screen.findByText('Erbil'));
    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('leaves a page to Home with its back button', async () => {
    finishFirstLaunch();
    await open('/privacy');
    await fireEvent.press(screen.getByTestId('top-bar-back'));
    expect(screen).toHavePathname('/');
  });

  it('closes the tour to its house, with Home behind that', async () => {
    finishFirstLaunch();
    sampleApi.controls.setLatency(60_000);
    await open('/house/UPL-0002/tour');
    await fireEvent.press(screen.getByTestId('tour-close'));
    expect(screen).toHavePathname('/house/UPL-0002');
    await back();
    expect(screen).toHavePathname('/');
  });

  it('closes a tour opened from its house back to that same page', async () => {
    finishFirstLaunch();
    sampleApi.controls.setLatency(60_000);
    await open('/house/UPL-0002');
    await act(() => {
      router.push('/house/UPL-0002/tour');
    });
    await fireEvent.press(screen.getByTestId('tour-close'));
    expect(screen).toHavePathname('/house/UPL-0002');
    await back();
    expect(screen).toHavePathname('/');
  });

  it('has Home behind a house that waited for the first launch', async () => {
    storage.set('locale', 'en');
    await open('/house/UPL-0002');
    expect(screen).toHavePathname('/intro');
    await act(() => {
      markIntroSeen();
    });
    await fireEvent.press(await screen.findByText('Slemani'));
    await waitFor(() => {
      expect(screen).toHavePathname('/house/UPL-0002');
    });
    await back();
    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it.each(['cold', 'warm'])('leaves a missing house to the one Home (%s start)', async (start) => {
    finishFirstLaunch();
    const missing = '/house/UPL-9999';
    await renderRouter(
      { ...routes, 'house/[code]/index': HouseScreen },
      { initialUrl: start === 'cold' ? missing : '/' },
    );
    if (start === 'warm') {
      await act(() => {
        router.push(missing);
      });
    }
    await fireEvent.press(await screen.findByText('See other houses'));
    expect(screen).toHavePathname('/');
    expect(router.canGoBack()).toBe(false);
  });

  it.each(['/nonsense', '/house/UPL-0002/nonsense'])(
    'says the page does not exist at %s, with a way Home',
    async (url) => {
      finishFirstLaunch();
      await open(url);
      expect(screen.getByText('This page does not exist')).toBeTruthy();
      await fireEvent.press(screen.getByText('Home'));
      expect(screen).toHavePathname('/');
      expect(screen.queryByText('This page does not exist')).toBeNull();
      expect(router.canGoBack()).toBe(false);
    },
  );

  it('starts the first launch at a wrong address, then opens Home', async () => {
    storage.set('locale', 'en');
    await open('/nonsense');
    expect(screen).toHavePathname('/intro');
    await act(() => {
      markIntroSeen();
    });
    await fireEvent.press(await screen.findByText('Slemani'));
    await waitFor(() => {
      expect(screen).toHavePathname('/');
    });
    expect(router.canGoBack()).toBe(false);
  });

  it('shows the update screen at a wrong address too', async () => {
    mockBuild.version = '0.0.9';
    finishFirstLaunch();
    keepCopy();
    await open('/nonsense');
    expect(screen.getByText('update screen')).toBeTruthy();
    expect(router.canGoBack()).toBe(false);
  });

  it('does not open a sheet before the first launch is finished', async () => {
    await open('/contact');
    expect(screen).toHavePathname('/language');
    expect(router.canGoBack()).toBe(false);
  });

  it('shows only the update screen to a build known to be too old', async () => {
    mockBuild.version = '0.0.9';
    finishFirstLaunch();
    keepCopy();
    await open('/contact?code=UPL-0002');
    expect(screen).toHavePathname('/update-required');
    expect(router.canGoBack()).toBe(false);
  });

  it('closes the sheet and Home when a fresh config asks for an update', async () => {
    mockBuild.version = '0.0.9';
    finishFirstLaunch();
    keepCopy({ minSupportedVersion: { ios: '0.0.1', android: '0.0.1' } });
    sampleApi.controls.setLatency(300);
    await open('/contact?code=UPL-0002');
    expect(screen).toHavePathname('/contact');
    expect(await screen.findByText('update screen', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen).toHavePathname('/update-required');
    expect(router.canGoBack()).toBe(false);
  });
});
