import { act, render, screen } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TopBar } from './top-bar';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const renderScrolledTo = async (y: number, raiseAfter?: number) => {
  const scrollY = makeMutable(0);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <TopBar
        title="About"
        scrollY={scrollY}
        onBack={jest.fn()}
        {...(raiseAfter === undefined ? {} : { raiseAfter })}
      />
    </SafeAreaProvider>,
  );
  await act(async () => {
    scrollY.set(y);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
};

describe('TopBar', () => {
  it('stays clear over a photo until the page has moved well up', async () => {
    await renderScrolledTo(40);
    expect(screen.queryByText('About')).toBeNull();
  });

  it('shows its title once the page has moved well up', async () => {
    await renderScrolledTo(121);
    expect(screen.getByText('About')).toBeTruthy();
  });

  it('can turn solid sooner, before a page title slides under the back button', async () => {
    await renderScrolledTo(40, 16);
    expect(screen.getByText('About')).toBeTruthy();
  });
});
