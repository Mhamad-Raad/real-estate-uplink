import { fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { I18nextProvider } from 'react-i18next';
import { MapSpikeControls, type ClusterReadout } from './map-spike-controls';
import type { CityMapHandle, ClusterResult } from '../map';
// The map's index loads the native map library, which these tests cannot start.
import { samplePins } from '../map/sample-pins';

// The kit's slider loads the gesture library, which starts native work these tests cannot do.
jest.mock('react-native-gesture-handler', () => ({}));

const [pin] = samplePins('erbil', 1);

const controls = (handle: CityMapHandle, readout: ClusterReadout, onNoCluster = jest.fn()) => (
  <I18nextProvider i18n={createTranslator('en')}>
    <MapSpikeControls
      map={{ current: handle }}
      pin={pin}
      readout={readout}
      onNoCluster={onNoCluster}
    />
  </I18nextProvider>
);

const handle = (result: Promise<ClusterResult>) => ({
  openLargestCluster: jest.fn(() => result),
  showPin: jest.fn(),
});

describe('MapSpikeControls', () => {
  it('shows nothing opened at first, then what a cluster opened', async () => {
    const map = handle(Promise.resolve('opened'));
    const view = await render(controls(map, null));
    expect(screen.queryByTestId('map-cluster-readout')).toBeNull();
    await view.rerender(controls(map, { count: 42, zoom: 13.5 }));
    expect(screen.getByTestId('map-cluster-readout')).toHaveTextContent(
      'Opened 42 houses at zoom 13.5',
    );
  });

  it('replaces "no cluster" with the cluster opened after it', async () => {
    const map = handle(Promise.resolve('opened'));
    const view = await render(controls(map, 'none'));
    expect(screen.getByTestId('map-cluster-readout')).toHaveTextContent('No cluster on screen');
    await view.rerender(controls(map, { count: 7, zoom: 15 }));
    expect(screen.getByTestId('map-cluster-readout')).toHaveTextContent(
      'Opened 7 houses at zoom 15',
    );
  });

  it.each<[string, Promise<ClusterResult>, number]>([
    ['there was no cluster', Promise.resolve('none'), 1],
    ['the map could not answer', Promise.reject(new Error('gone')), 1],
    ['a cluster opened', Promise.resolve('opened'), 0],
    ['the map closed first', Promise.resolve('stale'), 0],
  ])('reports "none" only when %s', async (_, result, calls) => {
    result.catch(() => undefined);
    const onNoCluster = jest.fn();
    const map = handle(result);
    await render(controls(map, null, onNoCluster));
    await fireEvent.press(screen.getByTestId('map-open-cluster'));
    expect(map.openLargestCluster).toHaveBeenCalled();
    expect(onNoCluster).toHaveBeenCalledTimes(calls);
  });

  it('opens the same seeded house every time', async () => {
    const map = handle(Promise.resolve('opened'));
    await render(controls(map, null));
    await fireEvent.press(screen.getByTestId('map-open-pin'));
    expect(map.showPin).toHaveBeenCalledWith(pin);
  });
});
