import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { changeLocale, needsRestartFor } from '@/lib/locale';
import { ToastProvider } from '@/ui';
import { submitForm } from '../submit/form-store';
import { AboutScreen } from './screens/about-screen';
import { PrivacyScreen } from './screens/privacy-screen';
import { SettingsScreen } from './screens/settings-screen';
import { TermsScreen } from './screens/terms-screen';

const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};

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
      <I18nextProvider i18n={createTranslator('en')}>
        <ToastProvider>{element}</ToastProvider>
      </I18nextProvider>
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
    await waitFor(() => {
      expect(changeLocale).toHaveBeenCalledWith('ckb');
    });
  });

  it('does nothing when the chosen language is already on', async () => {
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('English'));
    expect(changeLocale).not.toHaveBeenCalled();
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
      expect.objectContaining({ cancelable: true }),
    );
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    buttons.find(({ style }) => style === 'destructive')?.onPress?.();
    await waitFor(() => {
      expect(changeLocale).toHaveBeenCalledWith('ckb');
    });
  });

  it('keeps the language and the form when the question is cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    submitForm.editDraft({ ownerName: 'Hama' });
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('کوردی'));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    buttons.find(({ style }) => style === 'cancel')?.onPress?.();
    await fireEvent.press(screen.getByText('کوردی'));
    expect(alert).toHaveBeenCalledTimes(2);
    expect(changeLocale).not.toHaveBeenCalled();
    expect(submitForm.get().draft.ownerName).toBe('Hama');
  });

  it('does not ask when the switch keeps the reading direction', async () => {
    jest.mocked(needsRestartFor).mockReturnValueOnce(false);
    submitForm.editDraft({ ownerName: 'Hama' });
    await show(<SettingsScreen />);
    await fireEvent.press(screen.getByText('عربي'));
    await waitFor(() => {
      expect(changeLocale).toHaveBeenCalledWith('ar');
    });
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

  it('goes to Settings when a link opened the page with nothing behind it', async () => {
    mockRouter.back.mockClear();
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await show(<PrivacyScreen />);
    await fireEvent.press(screen.getByTestId('top-bar-back'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/settings');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});
