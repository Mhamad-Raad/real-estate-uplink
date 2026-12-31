import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { UplinkApiError } from '@uplink/api-client';
import { sampleAreaId } from '@uplink/contracts/samples';
import { storage } from '@/lib/storage';
import { useFilterStore } from '../filter-store';
import { EMPTY_FILTERS } from '../filters';
import {
  mockDraggedTo,
  mockFlownTo,
  mockGestures,
  MockCityMap,
  mockNetwork,
  mockNetworkModule,
  mockRouterCalls,
} from '../tests/mocks';
import { plain, renderScreen, sampleApiForTests } from '../tests/render';
import { ResultsScreen } from './results-screen';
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

const countText = () => plain(screen.getByTestId('results-count').props.children);

describe('ResultsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFilterStore.setState({ filters: EMPTY_FILTERS, cityId: null, view: 'list' });
    storage.set('cityId', slemani);
    mockNetwork.isConnected = true;
  });

  it('says when the phone is offline', async () => {
    mockNetwork.isConnected = false;
    await renderScreen(<ResultsScreen />);
    expect(await screen.findByText(/You are offline/)).toBeTruthy();
  });

  it('shows skeletons, then every house in the city with the count', async () => {
    const api = sampleApiForTests();
    const all = await api.public.listMapPins({ cityId: slemani });
    await renderScreen(<ResultsScreen />, { api });
    await waitFor(() => {
      expect(countText()).toBe(`${String(all.length)} houses`);
    });
    expect(screen.getByTestId('results-list')).toBeTruthy();
  });

  it('removes an active filter with its chip', async () => {
    useFilterStore.setState({ filters: { ...EMPTY_FILTERS, deal: 'rent' } });
    const api = sampleApiForTests();
    const rentals = await api.public.listMapPins({ cityId: slemani, deal: 'rent' });
    const all = await api.public.listMapPins({ cityId: slemani });
    await renderScreen(<ResultsScreen />, { api });
    await waitFor(() => {
      expect(countText()).toContain(String(rentals.length));
    });
    await fireEvent.press(screen.getByLabelText('Remove Rent'));
    await waitFor(() => {
      expect(countText()).toContain(String(all.length));
    });
    expect(useFilterStore.getState().filters.deal).toBeUndefined();
  });

  it('offers to clear filters when nothing matches', async () => {
    useFilterStore.setState({ filters: { ...EMPTY_FILTERS, q: 'no such house anywhere' } });
    await renderScreen(<ResultsScreen />);
    await fireEvent.press(await screen.findByText('Clear filters'));
    expect(useFilterStore.getState().filters).toEqual(EMPTY_FILTERS);
  });

  it('shows the error and loads again on retry', async () => {
    const api = sampleApiForTests();
    await renderScreen(<ResultsScreen />, { api });
    await screen.findAllByLabelText(/Save this house/);
    api.controls.setFailure('INTERNAL');
    useFilterStore.setState({ filters: { ...EMPTY_FILTERS, sort: 'price_asc' } });
    await fireEvent.press(await screen.findByText('Try again'));
    api.controls.setFailure(null);
    await fireEvent.press(await screen.findByText('Try again'));
    expect((await screen.findAllByLabelText(/Save this house/)).length).toBeGreaterThan(0);
  });

  it('shows the houses as pins and a tapped one as a card', async () => {
    const api = sampleApiForTests();
    const [first] = await api.public.listMapPins({ cityId: slemani });
    if (!first) throw new Error('The samples have houses in Slemani.');
    await renderScreen(<ResultsScreen />, { api });
    await fireEvent.press(await screen.findByText('Map'));
    await fireEvent.press(await screen.findByTestId(`pin-${first.id}`));
    expect(await screen.findByTestId('pin-sheet')).toBeTruthy();
    expect(await screen.findByLabelText(/Save this house/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pin-close'));
    expect(screen.queryByTestId('pin-sheet')).toBeNull();
    expect(useFilterStore.getState().view).toBe('map');
  });

  it('opens the filters sheet', async () => {
    await renderScreen(<ResultsScreen />);
    await fireEvent.press(await screen.findByTestId('results-filters'));
    expect(mockRouter.push).toHaveBeenCalledWith('/search');
  });

  it('loads the next page at the end of the list, and retries a page that failed', async () => {
    const api = sampleApiForTests();
    let failNext = true;
    const searchListings: typeof api.public.searchListings = (filters, page, options) => {
      if (page.cursor !== undefined && failNext) {
        failNext = false;
        return Promise.reject(new Error('The connection dropped.'));
      }
      return api.public.searchListings(filters, { ...page, limit: 2 }, options);
    };
    await renderScreen(<ResultsScreen />, {
      api: { ...api, public: { ...api.public, searchListings } },
    });
    expect(await screen.findAllByLabelText(/Save this house/)).toHaveLength(2);
    await fireEvent(screen.getByTestId('results-list'), 'endReached');
    await fireEvent.press(await screen.findByText('Try again'));
    // The list may ask for more pages on its own once it grows, so only the first page is exact.
    await waitFor(() => {
      expect(screen.getAllByLabelText(/Save this house/).length).toBeGreaterThan(2);
    });
  });

  it('says so when a tapped house is no longer listed', async () => {
    const api = sampleApiForTests();
    const [first] = await api.public.listMapPins({ cityId: slemani });
    if (!first) throw new Error('The samples have houses in Slemani.');
    const getListing = (code: string) =>
      code === first.code
        ? Promise.reject(new UplinkApiError('NOT_FOUND', 'Gone.'))
        : api.public.getListing(code);
    useFilterStore.setState({ view: 'map' });
    await renderScreen(<ResultsScreen />, {
      api: { ...api, public: { ...api.public, getListing } },
    });
    await fireEvent.press(await screen.findByTestId(`pin-${first.id}`));
    expect(await screen.findByText('This house is no longer listed.')).toBeTruthy();
  });

  it('closes a card for good when the filters change', async () => {
    const api = sampleApiForTests();
    const [first] = await api.public.listMapPins({ cityId: slemani });
    if (!first) throw new Error('The samples have houses in Slemani.');
    useFilterStore.setState({ view: 'map' });
    await renderScreen(<ResultsScreen />, { api });
    await fireEvent.press(await screen.findByTestId(`pin-${first.id}`));
    await screen.findByTestId('pin-sheet');
    await act(() => {
      useFilterStore.setState({ filters: { ...EMPTY_FILTERS, sort: 'hot' } });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('pin-sheet')).toBeNull();
    });
    await act(() => {
      useFilterStore.setState({ filters: EMPTY_FILTERS });
    });
    await screen.findByTestId(`pin-${first.id}`);
    expect(screen.queryByTestId('pin-sheet')).toBeNull();
  });

  it('searches the part of the map on screen, until its chip or the screen goes', async () => {
    const api = sampleApiForTests();
    const all = await api.public.listMapPins({ cityId: slemani });
    const [west, south, east, north] = mockDraggedTo.shown;
    const inside = all.filter(
      ({ point: { lng, lat } }) => lng >= west && lng <= east && lat >= south && lat <= north,
    );
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.length).toBeLessThan(all.length);
    const pinCount = () => screen.getByTestId('stub-map-count').props.children as unknown;
    useFilterStore.setState({ view: 'map' });
    const view = await renderScreen(<ResultsScreen />, { api });
    await waitFor(() => {
      expect(pinCount()).toBe(String(all.length));
    });
    expect(screen.queryByText('Search this area')).toBeNull();

    await fireEvent.press(screen.getByTestId('stub-map-drag'));
    await fireEvent.press(screen.getByText('Search this area'));
    expect(screen.queryByText('Search this area')).toBeNull();
    await waitFor(() => {
      expect(pinCount()).toBe(String(inside.length));
    });
    expect(countText()).toContain(String(inside.length));

    // The list shows the same houses, and the map opens on the same part again.
    await fireEvent.press(screen.getByText('List'));
    expect(await screen.findByLabelText('Remove Map area')).toBeTruthy();
    await fireEvent.press(screen.getByText('Map'));
    expect(screen.getByTestId('stub-map-start')).toHaveTextContent('part');

    await fireEvent.press(screen.getByLabelText('Remove Map area'));
    await waitFor(() => {
      expect(pinCount()).toBe(String(all.length));
    });

    await fireEvent.press(screen.getByTestId('stub-map-drag'));
    await fireEvent.press(screen.getByText('Search this area'));
    expect(useFilterStore.getState().filters.bbox).toBeDefined();
    await view.unmount();
    expect(useFilterStore.getState().filters.bbox).toBeUndefined();
  });

  it('searches where the map is now, also when it flew on after the drag', async () => {
    useFilterStore.setState({ view: 'map' });
    await renderScreen(<ResultsScreen />);
    await fireEvent.press(await screen.findByTestId('stub-map-fly'));
    expect(screen.queryByText('Search this area')).toBeNull();
    await fireEvent.press(screen.getByTestId('stub-map-drag'));
    await fireEvent.press(screen.getByTestId('stub-map-fly'));
    await fireEvent.press(screen.getByText('Search this area'));
    const [west, south, east, north] = mockFlownTo.shown;
    const box = useFilterStore.getState().filters.bbox;
    expect(box?.west).toBeCloseTo(west, 4);
    expect(box?.south).toBeCloseTo(south, 4);
    expect(box?.east).toBeCloseTo(east, 4);
    expect(box?.north).toBeCloseTo(north, 4);
  });

  it('forgets where the map was when it starts again or shows another city', async () => {
    useFilterStore.setState({ view: 'map' });
    await renderScreen(<ResultsScreen />);
    await fireEvent.press(await screen.findByTestId('stub-map-drag'));
    await fireEvent.press(screen.getByTestId('stub-map-restart'));
    expect(screen.queryByText('Search this area')).toBeNull();
    await fireEvent.press(screen.getByTestId('stub-map-drag'));
    expect(screen.getByText('Search this area')).toBeTruthy();
    await act(() => {
      storage.set('cityId', sampleAreaId('erbil'));
    });
    await waitFor(() => {
      expect(screen.queryByText('Search this area')).toBeNull();
    });
  });

  it('reaches every house that shares one point from the card', async () => {
    const api = sampleApiForTests();
    const all = await api.public.listMapPins({ cityId: slemani });
    const [first, second, third] = all;
    if (!first || !second || !third) throw new Error('The samples have houses in Slemani.');
    const listMapPins = () => Promise.resolve([first, { ...second, point: first.point }, third]);
    useFilterStore.setState({ view: 'map' });
    await renderScreen(<ResultsScreen />, {
      api: { ...api, public: { ...api.public, listMapPins } },
    });
    const selected = () => screen.getByTestId('stub-map-selected').props.children as unknown;
    await fireEvent.press(await screen.findByTestId(`pin-${first.id}`));
    expect(screen.getByText('House 1 of 2 here')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Next house'));
    expect(selected()).toBe(second.id);
    expect(screen.getByText('House 2 of 2 here')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Next house'));
    expect(selected()).toBe(first.id);
    await fireEvent.press(screen.getByLabelText('Previous house'));
    expect(selected()).toBe(second.id);
    // A house alone at its point has nothing to step through.
    await fireEvent.press(screen.getByTestId(`pin-${third.id}`));
    expect(selected()).toBe(third.id);
    expect(screen.queryByLabelText('Next house')).toBeNull();
  });

  it('replaces a card with the reason when its house is gone on a refresh', async () => {
    const api = sampleApiForTests();
    const [first] = await api.public.listMapPins({ cityId: slemani });
    if (!first) throw new Error('The samples have houses in Slemani.');
    useFilterStore.setState({ view: 'map' });
    const { client } = await renderScreen(<ResultsScreen />, { api });
    await fireEvent.press(await screen.findByTestId(`pin-${first.id}`));
    await screen.findByLabelText(/Save this house/);
    api.controls.setFailure('NOT_FOUND');
    await act(() => client.invalidateQueries());
    expect(await screen.findByText('This house is no longer listed.')).toBeTruthy();
    expect(screen.queryByLabelText(/Save this house/)).toBeNull();
  });

  it('drops areas picked in another city', async () => {
    storage.set('cityId', sampleAreaId('erbil'));
    useFilterStore.setState({
      filters: { ...EMPTY_FILTERS, deal: 'sale', areaIds: [sampleAreaId('sarchnar')] },
      cityId: slemani,
    });
    await renderScreen(<ResultsScreen />);
    expect(await screen.findByTestId('results-chip-deal')).toBeTruthy();
    expect(screen.queryByTestId(`results-chip-area-${sampleAreaId('sarchnar')}`)).toBeNull();
    storage.remove('cityId');
  });
});
