import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { storage } from '@/lib/storage';
import { renderOnboarding } from '../tests/render';
import { IntroScreen } from './intro-screen';

// The swipe needs native gesture work; the buttons do the same and are what these tests press.
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { readonly children: ReactNode }) => children,
  usePanGesture: () => ({}),
}));

beforeEach(() => {
  storage.clearAll();
});

const hasSeenIntro = () => storage.getBoolean('introSeen') === true;

it('walks through the three pages, then finishes', async () => {
  await renderOnboarding(<IntroScreen />);
  expect(screen.getByText('Walk through every house')).toBeTruthy();
  expect(screen.getByLabelText('Page 1 of 3')).toBeTruthy();
  expect(screen.getByText('Kitchen', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('Kitchen')).toBeNull();

  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('A better price through us')).toBeTruthy();
  expect(screen.getByLabelText('Page 2 of 3')).toBeTruthy();

  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('One place to ask')).toBeTruthy();
  expect(
    screen.getByText("The owner's number is never shown.", { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(hasSeenIntro()).toBe(false);

  await fireEvent.press(screen.getByText('Get started'));
  expect(hasSeenIntro()).toBe(true);
});

it("tells screen readers the owner's number stays hidden, though the picture is hidden", async () => {
  await renderOnboarding(<IntroScreen />);
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  expect(
    screen.getByLabelText(/We handle the rest\. The owner's number is never shown\./),
  ).toBeTruthy();
});

it('can be skipped from any page', async () => {
  await renderOnboarding(<IntroScreen />);
  await fireEvent.press(screen.getByText('Skip'));
  expect(hasSeenIntro()).toBe(true);
});

it('speaks Kurdish first', async () => {
  await renderOnboarding(<IntroScreen />, { locale: 'ckb' });
  expect(screen.getByText('بەناو هەموو خانووێکدا بڕۆ')).toBeTruthy();
  expect(screen.getByText('تێپەڕاندن')).toBeTruthy();
  expect(screen.getByText('دواتر')).toBeTruthy();
});

// The pictures are left out for screen readers: the title and line under them say it all.
const hidden = { includeHiddenElements: true };

it('shows the example prices on the second page with the saving', async () => {
  await renderOnboarding(<IntroScreen />);
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText(/176,000/, hidden)).toBeTruthy();
  expect(screen.getByText(/185,000/, hidden)).toBeTruthy();
  expect(screen.getByText(/You save .*9,000/, hidden)).toBeTruthy();
});
