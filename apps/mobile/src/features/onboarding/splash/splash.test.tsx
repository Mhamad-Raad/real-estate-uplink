import { render, screen } from '@testing-library/react-native';
import { useReduceMotion } from '@/lib/reduce-motion';
import { Splash } from './splash';

jest.mock('@/lib/reduce-motion', () => ({ useReduceMotion: jest.fn(() => false) }));

it('lies over the app, hidden from screen readers and taps', async () => {
  const onDone = jest.fn();
  await render(<Splash onDone={onDone} />);
  const splash = screen.getByTestId('splash', { includeHiddenElements: true });
  expect(splash.props.pointerEvents).toBe('none');
  expect(splash.props.accessibilityElementsHidden).toBe(true);
  expect(onDone).not.toHaveBeenCalled();
});

it('is skipped with Reduce Motion', async () => {
  jest.mocked(useReduceMotion).mockReturnValue(true);
  const onDone = jest.fn();
  await render(<Splash onDone={onDone} />);
  expect(screen.queryByTestId('splash', { includeHiddenElements: true })).toBeNull();
  expect(onDone).toHaveBeenCalled();
});
