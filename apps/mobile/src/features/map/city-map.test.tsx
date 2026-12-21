import type { PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { useImperativeHandle, type ReactNode, type Ref } from 'react';
import { I18nextProvider } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CITIES } from './cities';
import { CityMap } from './city-map';
import { PinCard } from './pin-card';
import { samplePins } from './sample-pins';

// The mocked components run only at render time, after these exist.
const mockUseImperativeHandle = useImperativeHandle;
const mockCamera = { jumpTo: jest.fn(), easeTo: jest.fn() };
const mockSource = { getClusterExpansionZoom: jest.fn<Promise<number>, [number]>() };
/** The parts of the press event the map code reads. */
type Press = { readonly nativeEvent: PressEventWithFeatures; readonly stopPropagation: () => void };
const mockPress: { current?: (event: Press) => void } = {};

// The kit's slider loads the gesture library, which starts native work these tests cannot do.
// Nothing here uses gestures.
jest.mock('react-native-gesture-handler', () => ({}));

jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: ({ children }: { readonly children: ReactNode }) => children,
  Camera: ({ ref }: { readonly ref: Ref<typeof mockCamera> }) => {
    mockUseImperativeHandle(ref, () => mockCamera);
    return null;
  },
  GeoJSONSource: ({
    ref,
    onPress,
  }: {
    readonly ref: Ref<typeof mockSource>;
    readonly onPress: (event: Press) => void;
  }) => {
    mockUseImperativeHandle(ref, () => mockSource);
    mockPress.current = onPress;
    return null;
  },
  Images: () => null,
  Layer: () => null,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};

const inApp = (element: ReactNode) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <I18nextProvider i18n={createTranslator('en')}>{element}</I18nextProvider>
  </SafeAreaProvider>
);

const show = (element: ReactNode) => render(inApp(element));

const tap = async (properties: GeoJSON.GeoJsonProperties) => {
  const stopPropagation = jest.fn();
  const nativeEvent: PressEventWithFeatures = {
    lngLat: [45.4, 35.5],
    point: [10, 10],
    features: [
      { type: 'Feature', geometry: { type: 'Point', coordinates: [45.4, 35.5] }, properties },
    ],
  };
  await act(async () => {
    mockPress.current?.({ nativeEvent, stopPropagation });
    // Lets the cluster zoom lookup finish.
    await Promise.resolve();
  });
  return stopPropagation;
};

const pins = samplePins('slemani', 20);

describe('CityMap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('selects a tapped pin', async () => {
    const onSelect = jest.fn();
    await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={onSelect} />,
    );
    const stopPropagation = await tap({ id: 'slemani-2' });
    expect(onSelect).toHaveBeenCalledWith('slemani-2');
    expect(stopPropagation).toHaveBeenCalled();
  });

  it('zooms into a tapped cluster until it falls apart', async () => {
    mockSource.getClusterExpansionZoom.mockResolvedValue(14);
    await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
    );
    await tap({ cluster: true, cluster_id: 3 });
    expect(mockSource.getClusterExpansionZoom).toHaveBeenCalledWith(3);
    expect(mockCamera.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [45.4, 35.5], zoom: 14 }),
    );
  });

  it('still opens a cluster when the map cannot say how far to zoom', async () => {
    mockSource.getClusterExpansionZoom.mockRejectedValue(new Error('gone'));
    await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
    );
    await tap({ cluster: true, cluster_id: 3 });
    expect(mockCamera.easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 16 }));
  });

  it('moves to the new city when it changes', async () => {
    const view = await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
    );
    await view.rerender(
      inApp(
        <CityMap city={CITIES.erbil} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
      ),
    );
    expect(mockCamera.jumpTo).toHaveBeenLastCalledWith({
      center: CITIES.erbil.center,
      zoom: CITIES.erbil.zoom,
    });
  });
});

describe('PinCard', () => {
  it('says the price, kind of house and code, and closes', async () => {
    const onClose = jest.fn();
    const pin = {
      id: 'slemani-0',
      code: 'UPL-0001',
      lngLat: [45.43, 35.56] as const,
      price: { amount: 12_000_000, currency: 'USD' as const },
      type: 'house' as const,
      bedrooms: 3,
    };
    await show(
      <View>
        <PinCard pin={{ ...pin, lngLat: [...pin.lngLat] }} onClose={onClose} />
      </View>,
    );
    const label = String(screen.getByTestId('map-pin-card').props.accessibilityLabel);
    expect(label.replace(/[\u2066-\u2069]/g, '')).toBe('$120,000. House · 3 bedrooms. UPL-0001');
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalled();
  });
});
