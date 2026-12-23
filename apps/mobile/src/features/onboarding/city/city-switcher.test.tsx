import { fireEvent, screen } from '@testing-library/react-native';
import { createSampleApi } from '@uplink/api-client/sample';
import { createSamples } from '@uplink/contracts/samples';
import { storage } from '@/lib/storage';
import { renderOnboarding } from '../tests/render';
import { CitySwitcher } from './city-switcher';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-gesture-handler', () => ({}));

const [, erbil] = createSamples().appConfig.cities;

beforeEach(() => {
  storage.clearAll();
  mockPush.mockClear();
});

it('shows the chosen city and opens the city sheet', async () => {
  if (!erbil) throw new Error('The samples have Erbil.');
  storage.set('cityId', erbil.id);
  await renderOnboarding(<CitySwitcher />, { locale: 'ckb' });
  expect(await screen.findByText('هەولێر')).toBeTruthy();
  expect(screen.getByLabelText('شار: هەولێر')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('city-switcher'));
  expect(mockPush).toHaveBeenCalledWith('/city-sheet');
});

it('falls back to the word "City" when the cities cannot load', async () => {
  await renderOnboarding(<CitySwitcher />, { api: createSampleApi({ failure: 'FORBIDDEN' }) });
  expect(await screen.findByText('City')).toBeTruthy();
});
