import { fireEvent, screen } from '@testing-library/react-native';
import { createSampleApi } from '@uplink/api-client/sample';
import { createSamples } from '@uplink/contracts/samples';
import { typography } from '@uplink/design-tokens';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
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

it('names the first city when the chosen one is no longer offered', async () => {
  storage.set('cityId', '018f0000-0000-7000-8000-000000000000');
  await renderOnboarding(<CitySwitcher />, { locale: 'en' });
  expect(await screen.findByText('Slemani')).toBeTruthy();
  expect(screen.getByLabelText('City: Slemani')).toBeTruthy();
});

it('falls back to the word "City" when the cities cannot load', async () => {
  await renderOnboarding(<CitySwitcher />, { api: createSampleApi({ failure: 'FORBIDDEN' }) });
  expect(await screen.findByText('City')).toBeTruthy();
});

it('is a screen title when large, and a smaller one by default, both easy to tap', async () => {
  if (!erbil) throw new Error('The samples have Erbil.');
  storage.set('cityId', erbil.id);
  const measure = async (element: ReactElement) => {
    const view = await renderOnboarding(element, { locale: 'en' });
    const name = await screen.findByText('Erbil');
    const style = StyleSheet.flatten(name.props.style) as { fontSize?: number };
    const target = StyleSheet.flatten(screen.getByTestId('city-switcher').props.style) as {
      minHeight?: number;
    };
    await view.unmount();
    return { size: style.fontSize, minHeight: target.minHeight };
  };
  expect(await measure(<CitySwitcher size="large" />)).toEqual({
    size: typography.latin.title1.size,
    minHeight: 44,
  });
  expect(await measure(<CitySwitcher />)).toEqual({
    size: typography.latin.title3.size,
    minHeight: 44,
  });
});
