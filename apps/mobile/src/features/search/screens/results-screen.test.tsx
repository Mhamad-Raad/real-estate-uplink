import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { sampleAreaId } from '@uplink/contracts/samples';
import { useFilterStore } from '../filter-store';
import { EMPTY_FILTERS } from '../filters';
import {
  mockGestures,
  MockCityMap,
  mockNetwork,
  mockNetworkModule,
  mockRouterCalls,
} from '../tests/mocks';
import { plain, renderScreen, sampleApiForTests } from '../tests/render';
import { ResultsScreen } from './results-screen';

const mockRouter = mockRouterCalls();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('react-native-gesture-handler', () => mockGestures());
jest.mock('@/features/map', () => ({ CityMap: MockCityMap }));
jest.mock('expo-network', () => mockNetworkModule());

const slemani = sampleAreaId('slemani');

const countText = () => plain(screen.getByTestId('results-count').props.children);

describe('ResultsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFilterStore.setState({ filters: EMPTY_FILTERS, view: 'list' });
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
});
