import { fireEvent, render, screen } from '@testing-library/react-native';
import type { Photo } from '@uplink/contracts';
import { createTranslator } from '@uplink/i18n/messages';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import type * as ReactNative from 'react-native';
import { FlatList } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PhotoGallery } from './photo-gallery';
import { PhotoViewer } from './photo-viewer';

// The gesture library binds to a UI thread as soon as it loads, and tests have none.
jest.mock('react-native-gesture-handler', () => ({}));

jest.mock('expo-status-bar', () => {
  const { Text } = jest.requireActual<typeof ReactNative>('react-native');
  return {
    StatusBar: ({ style }: { readonly style: string }) => (
      <Text testID="mock-status-bar">{style}</Text>
    ),
  };
});

const photos: readonly Photo[] = [1, 2, 3].map((number) => ({
  id: `0192d3a4-5b6c-7d8e-9f0a-00000000000${number}`,
  variants: [{ width: 800, url: `https://media.example.com/${number}.jpg` }],
  width: 800,
  height: 600,
  placeholder: null,
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const show = (element: ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <I18nextProvider i18n={createTranslator('en')}>{element}</I18nextProvider>
    </SafeAreaProvider>,
  );

const Gallery = () => (
  <PhotoGallery
    code="UPL-0001"
    photos={photos}
    status="published"
    isSample={false}
    scrollY={useSharedValue(0)}
    onWalkInside={undefined}
  />
);

// iOS reuses closed lists, and a paged one can come back away from its first photo.
describe('photo lists', () => {
  const scrollToIndex = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockReturnValue(undefined);
  beforeEach(() => {
    scrollToIndex.mockClear();
  });

  it('puts the house page on its first photo, once', async () => {
    await show(<Gallery />);
    const list = screen.getByTestId('photo-gallery-list');
    await fireEvent(list, 'contentSizeChange', 1170, 300);
    await fireEvent(list, 'contentSizeChange', 1200, 300);
    expect(scrollToIndex.mock.calls).toEqual([[{ index: 0, animated: false }]]);
  });

  it('puts the full-screen photos on the tapped photo', async () => {
    await show(<PhotoViewer isOpen photos={photos} startIndex={2} onClose={jest.fn()} />);
    const list = screen.getByTestId('photo-viewer-list');
    await fireEvent(list, 'contentSizeChange', 1170, 844);
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 2, animated: false });
  });
  it('asks for a light status bar only once the photos are up, or iOS keeps the old one', async () => {
    await show(<PhotoViewer isOpen photos={photos} startIndex={0} onClose={jest.fn()} />);
    const statusBar = () =>
      screen.queryByTestId('mock-status-bar', { includeHiddenElements: true });
    expect(statusBar()).toBeNull();
    await fireEvent(screen.getByTestId('photo-viewer-modal'), 'show');
    expect(statusBar()).toHaveTextContent('light');
  });
});
