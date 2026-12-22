import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { MapSpikeControls } from './map-spike-controls';
import { samplePins } from './sample-pins';
import type { CityMapHandle, OpenedCluster } from './use-map-actions';

// The kit's slider loads the gesture library, which starts native work these tests cannot do.
jest.mock('react-native-gesture-handler', () => ({}));

const [pin] = samplePins('erbil', 1);

const show = (handle: CityMapHandle, opened: OpenedCluster | null = null) =>
  render(
    <I18nextProvider i18n={createTranslator('en')}>
      <MapSpikeControls map={{ current: handle }} pin={pin} opened={opened} />
    </I18nextProvider>,
  );

const handle = (didOpen: boolean) => ({
  openLargestCluster: jest.fn(() => Promise.resolve(didOpen)),
  showPin: jest.fn(),
});

describe('MapSpikeControls', () => {
  it('shows nothing opened at first, then what a cluster opened', async () => {
    const view = await show(handle(true));
    expect(screen.queryByTestId('map-cluster-readout')).toBeNull();
    await view.rerender(
      <I18nextProvider i18n={createTranslator('en')}>
        <MapSpikeControls
          map={{ current: handle(true) }}
          pin={pin}
          opened={{ count: 42, zoom: 13.5 }}
        />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('map-cluster-readout')).toHaveTextContent(
      'Opened 42 houses at zoom 13.5',
    );
  });

  it('says when there was no cluster to open', async () => {
    const map = handle(false);
    await show(map);
    await fireEvent.press(screen.getByTestId('map-open-cluster'));
    expect(map.openLargestCluster).toHaveBeenCalled();
    expect(screen.getByTestId('map-cluster-readout')).toHaveTextContent('No cluster on screen');
  });

  it('opens the same seeded house every time', async () => {
    const map = handle(true);
    await show(map);
    await fireEvent.press(screen.getByTestId('map-open-pin'));
    expect(map.showPin).toHaveBeenCalledWith(pin);
  });
});
