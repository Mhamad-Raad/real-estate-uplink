import { createTranslator } from '@uplink/i18n/messages';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { scrollTo } from 'react-native-reanimated';
import type * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AUTO_SCROLL } from './auto-scroll';
import type * as AutoScroll from './auto-scroll';
import { GlassSpikeScreen } from './glass-spike-screen';

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
// The gesture library binds to a UI thread as soon as it loads, and tests have none. This screen
// draws nothing that needs it.
jest.mock('react-native-gesture-handler', () => ({}));
// Tests have no native list to scroll.
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof Reanimated>('react-native-reanimated');
  return { ...actual, __esModule: true, default: actual.default, scrollTo: jest.fn() };
});

// The real plan is 21 s of frames; on fake timers each one still costs real work, which went over
// the test limit on busy machines. A short plan runs the same phases in about a tenth of the frames.
jest.mock('./auto-scroll', () => {
  const actual = jest.requireActual<typeof AutoScroll>('./auto-scroll');
  const plan: AutoScroll.AutoScrollPlan = {
    ...actual.AUTO_SCROLL,
    settleMs: 200,
    durationMs: 2_000,
  };
  return {
    ...actual,
    AUTO_SCROLL: plan,
    runPhase: (elapsedMs: number) => {
      'worklet';
      return actual.runPhase(elapsedMs, plan);
    },
  };
});

const SECONDS = AUTO_SCROLL.durationMs / 1000;

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const show = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <I18nextProvider i18n={createTranslator('en')}>
        <GlassSpikeScreen />
      </I18nextProvider>
    </SafeAreaProvider>,
  );

const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, '');
const lines = () => screen.getAllByText(/./).map((node) => plain(String(node.props.children)));

describe('GlassSpikeScreen', () => {
  it('shows sample houses under the panel', async () => {
    await show();
    expect(screen.getAllByText('New house with a garden').length).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(`Run scrolls the list for ${SECONDS} s`))).toBeTruthy();
  });

  it('forces each kind of glass from the panel', async () => {
    await show();
    await fireEvent.press(screen.getByText('Solid'));
    expect(lines()).toContainEqual(expect.stringContaining('panel: solid'));
    await fireEvent.press(screen.getByText('Tint'));
    expect(lines()).toContainEqual(expect.stringContaining('panel: tint'));
  });

  it('scrolls for the planned time, keeps the mode, then shows both threads', async () => {
    jest.useFakeTimers();
    const { unmount } = await show();
    await fireEvent.press(screen.getByText('Run'));
    expect(screen.getByText(new RegExp(`Running for ${SECONDS} s`))).toBeTruthy();
    await fireEvent.press(screen.getByText('Solid'));
    expect(lines()).not.toContainEqual(expect.stringContaining('panel: solid'));

    await act(() =>
      jest.advanceTimersByTimeAsync(AUTO_SCROLL.settleMs + AUTO_SCROLL.durationMs + 500),
    );
    expect(scrollTo).toHaveBeenCalled();
    expect(screen.getByTestId('spike-result')).toBeTruthy();
    expect(lines()).toContainEqual(expect.stringMatching(/^UI [\d,.]+ fps · /));
    expect(lines()).toContainEqual(expect.stringMatching(/^JS [\d,.]+ fps · /));
    // Let the frame loop let go of the screen before real timers come back.
    await unmount();
    await act(() => jest.runOnlyPendingTimersAsync());
    jest.useRealTimers();
    // Stepping 20 s of frame callbacks one by one is slow on a busy machine.
  }, 30_000);
});
