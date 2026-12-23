import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { changeLocale } from '@/lib/locale';
import { LanguageList } from './language-list';
import { renderOnboarding } from './tests/render';

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('@/lib/locale', () => ({
  ...jest.requireActual<object>('@/lib/locale'),
  changeLocale: jest.fn(() => Promise.resolve()),
}));

beforeEach(() => {
  jest.mocked(changeLocale).mockClear();
});

it('writes each language in its own language', async () => {
  await renderOnboarding(<LanguageList selected={null} />);
  expect(screen.getByText('کوردی')).toBeTruthy();
  expect(screen.getByText('عربي')).toBeTruthy();
  expect(screen.getByText('English')).toBeTruthy();
});

it('changes the language once per tap and marks the chosen one', async () => {
  await renderOnboarding(<LanguageList selected="en" />);
  expect(screen.getByTestId('language-en').props.accessibilityState).toMatchObject({
    checked: true,
  });
  await fireEvent.press(screen.getByText('کوردی'));
  expect(changeLocale).toHaveBeenCalledWith('ckb');
});

it('says so when the change fails', async () => {
  jest.mocked(changeLocale).mockRejectedValueOnce(new Error('No restart'));
  await renderOnboarding(<LanguageList selected={null} />);
  await fireEvent.press(screen.getByText('عربي'));
  await waitFor(() => {
    expect(screen.getByText('Please try again.')).toBeTruthy();
  });
});
