import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { pickText } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import {
  MockCityMap,
  mockGestures,
  mockNetworkModule,
  mockRouterCalls,
} from '../../search/tests/mocks';
import { renderScreen, sampleApiForTests } from '../../search/tests/render';
import { storage } from '@/lib/storage';
// After the mocks it needs, which run as soon as the search feature loads.
import { useFilterStore } from '@/features/search';
import { HomeScreen } from './home-screen';
import { mockScreen } from '@/lib/tests/navigation';

const mockRouter = mockRouterCalls();
const mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => mockStack.navigation,
}));
jest.mock('react-native-gesture-handler', () => mockGestures());
jest.mock('@/features/map', () => ({ CityMap: MockCityMap }));
jest.mock('expo-network', () => mockNetworkModule());

const slemani = sampleAreaId('slemani');

describe('HomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFilterStore.setState({ filters: { sort: 'newest' }, cityId: null, view: 'list' });
    storage.set('cityId', slemani);
  });

  afterEach(() => {
    storage.remove('cityId');
  });

  it('shows the city as the title and the sections staff set up', async () => {
    const api = sampleApiForTests();
    const home = await api.public.getHome(slemani);
    await renderScreen(<HomeScreen />, { api });
    expect(screen.getByTestId('home-loading')).toBeTruthy();
    expect(await screen.findByText('Slemani')).toBeTruthy();
    const [first] = home.sections;
    if (!first) throw new Error('The samples have home sections.');
    expect(await screen.findByText(pickText(first.title, 'en'))).toBeTruthy();
  });

  it('is written in Kurdish first', async () => {
    await renderScreen(<HomeScreen />, { locale: 'ckb' });
    expect(await screen.findByText('سلێمانی')).toBeTruthy();
    expect(screen.getByText('بەدوای ناوچە، شەقام یان کۆددا بگەڕێ')).toBeTruthy();
  });

  it('opens Results through a quick chip, with that filter on', async () => {
    await renderScreen(<HomeScreen />);
    await fireEvent.press(await screen.findByTestId('home-quick-rent'));
    expect(useFilterStore.getState().filters.deal).toBe('rent');
    expect(mockRouter.push).toHaveBeenCalledWith('/results');
  });

  it('opens the search sheet with the text field ready, and the city switch', async () => {
    await renderScreen(<HomeScreen />);
    await fireEvent.press(await screen.findByTestId('home-search'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/search',
      params: { focus: 'text' },
    });
    await fireEvent.press(screen.getByTestId('city-switcher'));
    expect(mockRouter.push).toHaveBeenCalledWith('/city-sheet');
  });

  it('says when a city has no houses yet', async () => {
    const api = sampleApiForTests();
    const empty = {
      ...api,
      public: {
        ...api.public,
        getHome: (cityId: string) => Promise.resolve({ cityId, sections: [] }),
      },
    };
    await renderScreen(<HomeScreen />, { api: empty });
    expect(await screen.findByText('No houses here yet')).toBeTruthy();
  });

  it('shows the error when the cities cannot load, and loads again on retry', async () => {
    const api = sampleApiForTests();
    api.controls.setFailure('NETWORK');
    await renderScreen(<HomeScreen />, { api });
    const retry = await screen.findByText('Try again');
    api.controls.setFailure(null);
    await fireEvent.press(retry);
    expect(await screen.findByText('Slemani')).toBeTruthy();
  });

  it('shows the error when the sections cannot load, and loads again on retry', async () => {
    const api = sampleApiForTests();
    const getHome = jest
      .fn((cityId: string) => api.public.getHome(cityId))
      .mockRejectedValueOnce(new Error('The connection dropped.'));
    await renderScreen(<HomeScreen />, { api: { ...api, public: { ...api.public, getHome } } });
    await fireEvent.press(await screen.findByText('Try again'));
    await waitFor(() => {
      expect(screen.queryByText('Try again')).toBeNull();
    });
    expect(getHome).toHaveBeenCalledTimes(2);
  });
});
