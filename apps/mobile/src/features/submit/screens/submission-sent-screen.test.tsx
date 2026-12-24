import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { setStringAsync } from 'expo-clipboard';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { SubmissionSentScreen } from './submission-sent-screen';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
const mockParams = { reference: 'SUB-0042' };

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const show = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <I18nextProvider i18n={createTranslator('en')}>
        <ToastProvider>
          <SubmissionSentScreen />
        </ToastProvider>
      </I18nextProvider>
    </SafeAreaProvider>,
  );

const plain = (text: unknown) => String(text).replace(/[\u2066-\u2069]/g, '');

describe('SubmissionSentScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.reference = 'SUB-0042';
  });

  it('shows the reference left to right and copies it', async () => {
    await show();
    expect(screen.getByText('We got your house')).toBeTruthy();
    const reference = screen.getByTestId('submission-reference');
    expect(plain(reference.props.children)).toBe('SUB-0042');
    expect(reference.props.children).toMatch(/^\u2066/);
    await fireEvent.press(screen.getByText('Copy'));
    expect(setStringAsync).toHaveBeenCalledWith('SUB-0042');
    expect(await screen.findByText('Reference copied')).toBeTruthy();
  });

  it('says what happens next and leads home or to another house', async () => {
    await show();
    expect(screen.getByText('What happens next?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Home'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    await fireEvent.press(screen.getByText('List another house'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/submit');
  });

  it('does not show a reference it does not know', async () => {
    mockParams.reference = '<script>';
    await show();
    expect(screen.getByText('We do not know this reference')).toBeTruthy();
    expect(screen.queryByTestId('submission-reference')).toBeNull();
  });
});
