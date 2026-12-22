import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { changeLocale, needsRestartFor } from '@/lib/locale';
import { submitForm } from '../submit/form-store';
import { AboutScreen } from './screens/about-screen';
import { PrivacyScreen } from './screens/privacy-screen';
import { SettingsScreen } from './screens/settings-screen';
import { TermsScreen } from './screens/terms-screen';

const mockRouter = { push: jest.fn(), back: jest.fn() };

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}));
jest.mock('@/lib/locale', () => ({
  ...jest.requireActual<object>('@/lib/locale'),
  changeLocale: jest.fn(() => Promise.resolve()),
  needsRestartFor: jest.fn(() => true),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const show = (element: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={createTranslator('en')}>{element}</I18nextProvider>
    </SafeAreaProvider>,
  );

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    submitForm.reset();
  });

  it('opens each page and shows the app version', async () => {
    await show(<SettingsScreen />);
    for (const [label, href] of [
      ['City', '/city'],
      ['Contact us', '/contact'],
      ['About Uplink', '/about'],
      ['Privacy policy', '/privacy'],
      ['Terms of use', '/terms'],
    ] as const) {
      await fireEvent.press(screen.getByText(label));
      expect(mockRouter.push).toHaveBeenLastCalledWith(href);
    }
    expect(screen.getByText('Version')).toBeTruthy();
    expect(screen.getByText(/^\u2066?0\.1\.0\u2069?$/)).toBeTruthy();
  });

  it('changes the language at once when no form would be lost', async () => {
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('کوردی'));
    expect(changeLocale).toHaveBeenCalledWith('ckb');
  });

  it('asks first when the restart would lose a half-filled house form', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    submitForm.editDraft({ ownerName: 'Hama' });
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('کوردی'));
    expect(changeLocale).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      'Change the language?',
      expect.any(String),
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    buttons.find(({ style }) => style === 'destructive')?.onPress?.();
    expect(changeLocale).toHaveBeenCalledWith('ckb');
  });

  it('does not ask when the switch keeps the reading direction', async () => {
    jest.mocked(needsRestartFor).mockReturnValueOnce(false);
    submitForm.editDraft({ ownerName: 'Hama' });
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('عربي'));
    expect(changeLocale).toHaveBeenCalledWith('ar');
  });
});

describe('legal pages', () => {
  it('privacy names the map tile host and the install number', async () => {
    await show(<PrivacyScreen />);
    expect(screen.getAllByText('Privacy policy').length).toBeGreaterThan(0);
    expect(screen.getByText(/tiles\.openfreemap\.org/)).toBeTruthy();
    expect(screen.getByText('The install number')).toBeTruthy();
    expect(screen.getByText(/never sent to us/)).toBeTruthy();
    expect(screen.getAllByRole('header').length).toBeGreaterThan(10);
  });

  it('terms and about read as sections, and back goes back', async () => {
    const view = await show(<TermsScreen />);
    expect(screen.getByText('Prices')).toBeTruthy();
    await view.unmount();
    await show(<AboutScreen />);
    expect(screen.getByText('Walk through every house')).toBeTruthy();
    expect(screen.getByText(/^Version \u2066?0\.1\.0\u2069?$/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('top-bar-back'));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
