import { render, screen } from '@testing-library/react-native';
import { useReduceMotion } from '@/lib/reduce-motion';
import { Splash } from './splash';

jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: jest.fn(() => false) }));

it('lies over the app, hidden from screen readers and taps', async () => {
  await render(<Splash />);
  const splash = screen.getByTestId('splash', { includeHiddenElements: true });
  expect(splash.props.pointerEvents).toBe('none');
  expect(splash.props.accessibilityElementsHidden).toBe(true);
});

it('is skipped with Reduce Motion', async () => {
  jest.mocked(useReduceMotion).mockReturnValue(true);
  await render(<Splash />);
  expect(screen.queryByTestId('splash', { includeHiddenElements: true })).toBeNull();
});
