import { render, screen } from '@testing-library/react-native';
import type { SymbolViewProps } from 'expo-symbols';
import type * as ReactNative from 'react-native';
import { Dimensions, Platform } from 'react-native';
import { Icon } from './icon';

jest.mock('expo-symbols', () => {
  const { Text } = jest.requireActual<typeof ReactNative>('react-native');
  return {
    SymbolView: ({ size, style }: SymbolViewProps) => (
      <Text testID="symbol" style={style}>
        {size}
      </Text>
    ),
  };
});

const window = { width: 390, height: 844, scale: 2, fontScale: 1.25 };

describe('Icon with large text', () => {
  beforeEach(() => {
    Dimensions.set({ window, screen: window });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    Dimensions.set({ window: { ...window, fontScale: 1 }, screen: { ...window, fontScale: 1 } });
  });

  it('asks Android for a smaller letter, which grows to fit the box', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(<Icon name="bed" size={20} />);
    expect(screen.getByTestId('symbol')).toHaveTextContent('16');
    expect(screen.getByTestId('symbol')).toHaveStyle({ width: 20, height: 20 });
  });

  it('keeps the size on iOS, where icons do not follow the text size', async () => {
    await render(<Icon name="bed" size={20} />);
    expect(screen.getByTestId('symbol')).toHaveTextContent('20');
  });
});
