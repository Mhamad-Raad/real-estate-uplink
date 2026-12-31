import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { sampleAreaId } from '@uplink/contracts/samples';
import { useFilterStore } from '../filter-store';
import { EMPTY_FILTERS } from '../filters';
import { mockGestures, mockNetworkModule, mockRouterCalls } from '../tests/mocks';
import { renderScreen, sampleApiForTests } from '../tests/render';
import { SearchSheet } from './search-sheet';

const mockRouter = mockRouterCalls();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ focus: 'text' }),
}));
jest.mock('react-native-gesture-handler', () => mockGestures());
jest.mock('expo-network', () => mockNetworkModule());

const slemani = sampleAreaId('slemani');

describe('SearchSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFilterStore.setState({ filters: EMPTY_FILTERS, cityId: null, view: 'list' });
  });

  it('counts the matches live and opens Results with the filters on Show', async () => {
    const api = sampleApiForTests();
    const all = await api.public.listMapPins({ cityId: slemani });
    const rentals = await api.public.listMapPins({ cityId: slemani, deal: 'rent' });
    await renderScreen(<SearchSheet />, { api });
    expect(await screen.findByText(`Show ${String(all.length)} houses`)).toBeTruthy();
    await fireEvent.press(screen.getByText('Rent'));
    expect(await screen.findByText(`Show ${String(rentals.length)} houses`)).toBeTruthy();
    // Nothing is applied until Show.
    expect(useFilterStore.getState().filters.deal).toBeUndefined();
    await fireEvent.press(screen.getByText(`Show ${String(rentals.length)} houses`));
    expect(useFilterStore.getState().filters.deal).toBe('rent');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/results');
  });

  it('shows installment limits only for installments and the period only for rent', async () => {
    await renderScreen(<SearchSheet />);
    await screen.findByText('Payment');
    expect(screen.queryByText('Down payment up to')).toBeNull();
    expect(screen.queryByText('Rent period')).toBeNull();
    await fireEvent.press(screen.getByTestId('filter-payment-2'));
    expect(screen.getByText('Down payment up to')).toBeTruthy();
    await fireEvent.press(screen.getByText('Rent'));
    expect(screen.queryByText('Payment')).toBeNull();
    expect(screen.queryByText('Down payment up to')).toBeNull();
    expect(screen.getByText('Rent period')).toBeTruthy();
  });

  it('searches by text and clears everything', async () => {
    useFilterStore.setState({ filters: { ...EMPTY_FILTERS, hasTour: true } });
    await renderScreen(<SearchSheet />);
    await fireEvent.changeText(await screen.findByTestId('search-text'), 'no such house anywhere');
    await waitFor(() => {
      expect(screen.getByText('No houses match')).toBeTruthy();
    });
    await fireEvent.press(screen.getByText('Clear filters'));
    await fireEvent.press(await screen.findByText(/^Show \d+ houses$/));
    expect(useFilterStore.getState().filters).toEqual(EMPTY_FILTERS);
  });

  it('picks an area from the city list, found with any keyboard', async () => {
    await renderScreen(<SearchSheet />);
    await fireEvent.changeText(await screen.findByTestId('filter-area-text'), 'بهختياري');
    await fireEvent.press(await screen.findByText('Bakhtiari'));
    await fireEvent.press(await screen.findByText(/^Show \d+ houses?$/));
    expect(useFilterStore.getState().filters.areaIds).toEqual([sampleAreaId('bakhtiari')]);
  });

  it('shows that only a part of the map is searched, and looks in the whole city again', async () => {
    useFilterStore.setState({
      filters: { ...EMPTY_FILTERS, bbox: { west: 45.4, south: 35.55, east: 45.45, north: 35.6 } },
    });
    await renderScreen(<SearchSheet />);
    await fireEvent.press(await screen.findByLabelText('Remove Map area'));
    await fireEvent.press(await screen.findByText(/^Show \d+ houses$/));
    expect(useFilterStore.getState().filters).toEqual(EMPTY_FILTERS);
  });

  it('shows an error when the city list cannot load', async () => {
    const api = sampleApiForTests();
    api.controls.setFailure('NETWORK');
    await renderScreen(<SearchSheet />, { api });
    expect(await screen.findByText('Try again')).toBeTruthy();
  });

  it('applies the search from the keyboard key too, with the text tidied', async () => {
    await renderScreen(<SearchSheet />);
    const field = await screen.findByTestId('search-text');
    await fireEvent.changeText(field, '  sarchnar  ');
    await fireEvent(field, 'submitEditing');
    expect(useFilterStore.getState().filters.q).toBe('sarchnar');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/results');
  });

  it('shows the price only once the deal says which track prices are on', async () => {
    await renderScreen(<SearchSheet />);
    await screen.findByText('Payment');
    expect(screen.queryByLabelText(/^Price, From/)).toBeNull();
    await fireEvent.press(screen.getByText('Buy'));
    expect(screen.getByLabelText(/^Price, From/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Rent'));
    expect(screen.queryByLabelText(/^Rent amount, From/)).toBeNull();
    await fireEvent.press(screen.getByText('Monthly'));
    expect(screen.getByLabelText(/^Rent amount, From/)).toBeTruthy();
  });

  it('offers a retry when the areas cannot load', async () => {
    const api = sampleApiForTests();
    const listAreas = jest
      .fn((cityId: string) => api.public.listAreas(cityId))
      .mockRejectedValueOnce(new Error('The connection dropped.'));
    await renderScreen(<SearchSheet />, {
      api: { ...api, public: { ...api.public, listAreas } },
    });
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('Bakhtiari')).toBeTruthy();
  });
});
