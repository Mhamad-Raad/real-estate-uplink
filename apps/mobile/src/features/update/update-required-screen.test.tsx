import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { Linking } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { UpdateRequiredScreen } from './screens/update-required-screen';
import { storeLink } from './store-link';

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('./store-link', () => ({ storeLink: jest.fn() }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const show = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={createTranslator('en')}>
        <ToastProvider>
          <UpdateRequiredScreen />
        </ToastProvider>
      </I18nextProvider>
    </SafeAreaProvider>,
  );

const STORE = 'https://play.google.com/store/apps/details?id=com.uplinkstudio.realestate';

it('explains and opens the store page', async () => {
  jest.mocked(storeLink).mockReturnValue(STORE);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await show();
  expect(screen.getByText('Please update the app')).toBeTruthy();
  await fireEvent.press(screen.getByText('Update now'));
  expect(open).toHaveBeenCalledWith(STORE);
});

it('says where to look when the store cannot open', async () => {
  jest.mocked(storeLink).mockReturnValue(STORE);
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No store'));
  await show();
  await fireEvent.press(screen.getByText('Update now'));
  await waitFor(() => {
    expect(screen.getByText(/look for Uplink Real Estate there/)).toBeTruthy();
  });
});

it('says where to look when the app has no store page yet', async () => {
  jest.mocked(storeLink).mockReturnValue(undefined);
  await show();
  await fireEvent.press(screen.getByText('Update now'));
  expect(screen.getByText(/look for Uplink Real Estate there/)).toBeTruthy();
});
