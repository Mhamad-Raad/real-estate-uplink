import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import {
  encodeTourMessage,
  parseTourCommand,
  type TourCommand,
  type TourEvent,
} from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { createTranslator } from '@uplink/i18n/messages';
import { useEffect, useImperativeHandle, type Ref } from 'react';
import { I18nextProvider } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { provideBundledMedia } from '@/lib/bundled-media';
import { storage } from '@/lib/storage';
import { sampleMedia } from '@/mocks';
import { GYROSCOPE_HINT_KEY } from '../use-tour-note';
import { TourScreen } from './tour-screen';

// The mocked modules run only at render time, after these exist.
const mockUseImperativeHandle = useImperativeHandle;
const mockUseEffect = useEffect;
type PageProps = {
  readonly onMessage: (event: { readonly nativeEvent: { readonly data: string } }) => void;
  readonly onRenderProcessGone: () => void;
};
const mockPage: { props?: PageProps; scripts: string[]; mounts: number } = {
  scripts: [],
  mounts: 0,
};
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
/** The page under the tour. */
const mockBehind = { name: 'house/[code]/index' };
const mockNetwork = { isConnected: true, isInternetReachable: true };
const mockParams = { code: '' };
/** Another screen opens over the tour. */
const mockLeave: { now?: () => void } = {};

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-network', () => ({
  useNetworkState: () => mockNetwork,
}));
jest.mock(
  '@uplink/tour-viewer/webview-html',
  () => ({ default: '<html></html>', allowsLocalMedia: false }),
  {
    virtual: true,
  },
);
jest.mock('react-native-webview', () => ({
  WebView: ({ ref, ...props }: PageProps & { readonly ref: Ref<object> }) => {
    mockUseImperativeHandle(ref, () => ({
      injectJavaScript: (script: string) => {
        mockPage.scripts.push(script);
      },
    }));
    mockPage.props = props;
    mockUseEffect(() => {
      mockPage.mounts += 1;
    }, []);
    return null;
  },
}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => ({ getState: () => ({ index: 1, routes: [mockBehind, { name: 'tour' }] }) }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => () => void) => {
    mockUseEffect(() => {
      mockLeave.now = effect();
    }, [effect]);
  },
}));

const SCRIPT = /^window\.uplinkTour && window\.uplinkTour\.receive\((.*)\); true;$/s;

const sent = (): TourCommand[] =>
  mockPage.scripts.map((script) => {
    const parsed = parseTourCommand(JSON.parse(SCRIPT.exec(script)?.[1] ?? '""') as string);
    if (!parsed.ok) throw new Error(parsed.reason);
    return parsed.message;
  });

const page = async (event: TourEvent) => {
  await act(() => {
    mockPage.props?.onMessage({ nativeEvent: { data: encodeTourMessage(event) } });
  });
};

const samples = createSamples();
const tourCode = () => {
  const tour = samples.tours.find(({ scenes }) => scenes.length === 4);
  const code = samples.listings.find(({ id }) => id === tour?.listingId)?.code;
  if (code === undefined) throw new Error('A sample house has a four-room tour.');
  return code;
};

// The app's toasts are left out on purpose: the tour shows its own messages.
const show = async (api: SampleApi = createSampleApi()) => {
  const queryClient = createQueryClient();
  // No retries, and no cache timers left running after a test.
  queryClient.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } });
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <I18nextProvider i18n={createTranslator('en')}>
          <TourScreen />
        </I18nextProvider>
      </UplinkApiProvider>
    </SafeAreaProvider>,
  );
};

/** Opens the tour and lets the page show its first room. */
const showFirstRoom = async (api?: SampleApi) => {
  await show(api);
  await screen.findByTestId('tour-info');
  await page({ type: 'ready' });
  await page({ type: 'sceneChanged', sceneId: 'hall' });
};

beforeEach(() => {
  mockPage.scripts = [];
  mockPage.mounts = 0;
  delete mockPage.props;
  mockParams.code = tourCode();
  storage.clearAll();
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  mockBehind.name = 'house/[code]/index';
});

describe('TourScreen', () => {
  it('hands the page the bundled sample rooms, then the tour, and names the room', async () => {
    provideBundledMedia(sampleMedia);
    await show();
    expect(await screen.findByTestId('tour-loading')).toBeTruthy();
    await screen.findByLabelText('About this tour');
    await page({ type: 'ready' });
    const commands = sent();
    expect(commands.at(-1)).toMatchObject({ type: 'load', locale: 'en' });
    expect(commands.filter(({ type }) => type === 'localFile')).toHaveLength(4 * 9);
    await page({ type: 'sceneChanged', sceneId: 'hall' });
    expect(screen.getByTestId('tour-room-name').props.children).toBe('Hall');
  });

  it('jumps to a room picked from the list', async () => {
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-rooms'));
    expect(screen.getByText('You are here')).toBeTruthy();
    mockPage.scripts = [];
    await fireEvent.press(screen.getByTestId('tour-room-garden'));
    expect(sent()).toEqual([{ type: 'goToScene', sceneId: 'garden' }]);
    expect(screen.queryByText('You are here')).toBeNull();
  });

  it('shows a loader until the picked room arrives', async () => {
    await showFirstRoom();
    expect(screen.queryByTestId('tour-room-loading')).toBeNull();
    await fireEvent.press(screen.getByTestId('tour-rooms'));
    await fireEvent.press(screen.getByTestId('tour-room-garden'));
    expect(screen.getByTestId('tour-room-loading')).toBeTruthy();
    expect(screen.getByLabelText('Opening the tour')).toBeTruthy();
    await page({ type: 'sceneChanged', sceneId: 'garden' });
    expect(screen.queryByTestId('tour-room-loading')).toBeNull();
  });

  it('shows a loader after a door tap, and the room list can take it back', async () => {
    await showFirstRoom();
    await page({ type: 'sceneChanging', sceneId: 'kitchen' });
    expect(screen.getByTestId('tour-room-loading')).toBeTruthy();
    mockPage.scripts = [];
    await fireEvent.press(screen.getByTestId('tour-rooms'));
    await fireEvent.press(screen.getByTestId('tour-room-hall'));
    expect(sent()).toEqual([{ type: 'goToScene', sceneId: 'hall' }]);
    await page({ type: 'sceneChanging', sceneId: 'hall' });
    await page({ type: 'sceneChanged', sceneId: 'hall' });
    expect(screen.queryByTestId('tour-room-loading')).toBeNull();
  });

  it('takes the loader away when the room behind a door fails', async () => {
    await showFirstRoom();
    await page({ type: 'sceneChanging', sceneId: 'kitchen' });
    await page({ type: 'error', code: 'panorama', detail: 'Tile 0_0' });
    expect(screen.queryByTestId('tour-room-loading')).toBeNull();
    expect(screen.getByText('That did not work')).toBeTruthy();
  });

  it('goes back to the room on screen while a picked one loads', async () => {
    await showFirstRoom();
    mockPage.scripts = [];
    // The second garden is no new wish, so nothing is sent for it.
    for (const room of ['garden', 'garden', 'hall']) {
      await fireEvent.press(screen.getByTestId('tour-rooms'));
      await fireEvent.press(screen.getByTestId(`tour-room-${room}`));
    }
    expect(sent()).toEqual([
      { type: 'goToScene', sceneId: 'garden' },
      { type: 'goToScene', sceneId: 'hall' },
    ]);
  });

  it('closes an open panel when another screen opens, or it would stay on top of it', async () => {
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-rooms'));
    expect(screen.getByText('You are here')).toBeTruthy();
    await act(() => {
      mockLeave.now?.();
    });
    expect(screen.queryByText('You are here')).toBeNull();
  });

  it('closes the info panel and opens the contact sheet for this house from Ask', async () => {
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-info'));
    await fireEvent.press(await screen.findByText('Ask about this house'));
    expect(screen.queryByText('Ask about this house')).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/contact',
      params: { code: tourCode() },
    });
  });

  it('shows the title of a tapped info point, and closes it', async () => {
    await showFirstRoom();
    await page({ type: 'sceneChanged', sceneId: 'kitchen' });
    await page({ type: 'hotspotTapped', sceneId: 'kitchen', hotspotId: 'oven' });
    expect(screen.getByText('New oven')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Close').at(-1) ?? screen.getByText('New oven'));
    expect(screen.queryByText('New oven')).toBeNull();
  });

  it('follows the phone after asking, with a hint the first time only', async () => {
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-gyroscope'));
    expect(sent().at(-1)).toEqual({ type: 'gyroscope', isOn: true });
    expect(screen.getByTestId('tour-gyroscope').props.accessibilityState).toMatchObject({
      busy: true,
    });
    await page({ type: 'gyroscope', state: 'on' });
    expect(screen.getByTestId('tour-gyroscope').props.accessibilityState).toMatchObject({
      busy: false,
    });
    expect(screen.getByText('Move your phone to look around')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tour-gyroscope'));
    expect(sent().at(-1)).toEqual({ type: 'gyroscope', isOn: false });
    await page({ type: 'gyroscope', state: 'off' });
    expect(screen.queryByText('Move your phone to look around')).toBeNull();
    await fireEvent.press(screen.getByTestId('tour-gyroscope'));
    await page({ type: 'gyroscope', state: 'on' });
    expect(screen.queryByText('Move your phone to look around')).toBeNull();
    expect(storage.getBoolean(GYROSCOPE_HINT_KEY)).toBe(true);
  });

  it.each([
    ['denied', 'Motion access is off. You can still drag to look around.'],
    ['unavailable', 'This phone cannot follow movement. Drag to look around.'],
  ] as const)('says so inside the tour when motion access is %s', async (state, words) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-gyroscope'));
    await page({ type: 'gyroscope', state });
    expect(screen.getByText(words)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(words);
    await fireEvent.press(screen.getByTestId('tour-note'));
    expect(screen.queryByText(words)).toBeNull();
  });

  it('tries again after a viewer error with a new page in the same room', async () => {
    await showFirstRoom();
    await page({ type: 'sceneChanged', sceneId: 'kitchen' });
    expect(screen.getByTestId('tour-page').props).toMatchObject({
      accessibilityElementsHidden: false,
      importantForAccessibility: 'auto',
    });
    await page({ type: 'error', code: 'panorama', detail: 'Tile 0_0' });
    expect(screen.getByText('That did not work')).toBeTruthy();
    // Screen readers find the message, not the page under it.
    expect(screen.getByTestId('tour-page', { includeHiddenElements: true }).props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    expect(mockPage.mounts).toBe(1);
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockPage.mounts).toBe(2);
    expect(screen.queryByText('That did not work')).toBeNull();
    await page({ type: 'ready' });
    expect(sent().at(-1)).toMatchObject({ type: 'load', sceneId: 'kitchen' });
  });

  it('asks for the tour again on Try again, and says so when staff hid it meanwhile', async () => {
    const api = createSampleApi();
    const getTour = jest.spyOn(api.public, 'getTour');
    await showFirstRoom(api);
    getTour.mockRejectedValueOnce(new UplinkApiError('NOT_FOUND', 'No tour.'));
    await page({ type: 'error', code: 'panorama', detail: 'gone' });
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('We could not find this tour')).toBeTruthy();
    expect(screen.queryByTestId('tour-rooms')).toBeNull();
  });

  it('opens a tour that staff replaced in the room the visitor was in', async () => {
    const api = createSampleApi();
    const getTour = jest.spyOn(api.public, 'getTour');
    await showFirstRoom(api);
    await page({ type: 'sceneChanged', sceneId: 'kitchen' });
    const old = await api.public.getTour(tourCode(), 'en');
    const scenes = old.scenes.map((scene) => ({ ...scene, name: `New ${scene.name}` }));
    getTour.mockResolvedValueOnce({ ...old, scenes });
    await page({ type: 'error', code: 'panorama', detail: 'gone' });
    await fireEvent.press(screen.getByText('Try again'));
    await page({ type: 'ready' });
    await waitFor(() => {
      const load = sent().at(-1);
      if (load?.type !== 'load') throw new Error('The tour is loaded last.');
      expect(load.sceneId).toBe('kitchen');
      expect(load.tour.scenes.map(({ name }) => name)).toContain('New Hall');
    });
  });

  it('keeps the tour that is on the phone when Try again finds no internet', async () => {
    const api = createSampleApi();
    await showFirstRoom(api);
    api.controls.setFailure('NETWORK');
    await page({ type: 'error', code: 'panorama', detail: 'offline' });
    await fireEvent.press(screen.getByText('Try again'));
    await page({ type: 'ready' });
    await page({ type: 'sceneChanged', sceneId: 'hall' });
    expect(screen.getByTestId('tour-room-name').props.children).toBe('Hall');
    expect(screen.queryByText('That did not work')).toBeNull();
  });

  it('shows the house photos when the phone cannot draw the tour', async () => {
    await showFirstRoom();
    await page({ type: 'error', code: 'noWebgl' });
    expect(screen.getByText('This phone cannot show the 360° tour.')).toBeTruthy();
    expect(await screen.findByTestId('tour-gallery')).toBeTruthy();
    expect(screen.queryByTestId('tour-rooms')).toBeNull();
  });

  it('tells the visitor when it switched to lighter pictures', async () => {
    await showFirstRoom();
    await page({ type: 'error', code: 'contextLost' });
    expect(screen.getByText('Showing lighter pictures to save memory.')).toBeTruthy();
    expect(mockPage.mounts).toBe(2);
  });

  it('goes to the house page on Close when a link opened the tour over Home', async () => {
    mockBehind.name = '(tabs)';
    await showFirstRoom();
    await fireEvent.press(screen.getByTestId('tour-close'));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/house/[code]',
      params: { code: tourCode() },
    });
  });
});

describe('TourScreen without a tour', () => {
  it('says the tour is missing, and closes', async () => {
    mockParams.code = 'UPL-9999';
    await show();
    expect(await screen.findByText('We could not find this tour')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tour-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('never asks the API for a broken code, and closes to Home', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    mockParams.code = 'not-a-code';
    const api = createSampleApi();
    const getTour = jest.spyOn(api.public, 'getTour');
    await show(api);
    expect(screen.getByText('We could not find this tour')).toBeTruthy();
    expect(getTour).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('tour-close'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('says there is no internet, and tries again', async () => {
    const api = createSampleApi({ failure: 'NETWORK' });
    await show(api);
    expect(await screen.findByText(createTranslator('en').t('states.offline'))).toBeTruthy();
    api.controls.setFailure(null);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByLabelText('About this tour')).toBeTruthy();
  });

  it('offers to try again when the tour did not arrive', async () => {
    const api = createSampleApi({ failure: 'INTERNAL' });
    await show(api);
    expect(await screen.findByText('That did not work')).toBeTruthy();
    api.controls.setFailure(null);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByLabelText('About this tour')).toBeTruthy();
  });
});
