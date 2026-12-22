import type { PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { createRef, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { I18nextProvider } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { CITIES } from './cities';
import { CityMap } from './city-map';
import type { CityMapHandle, ClusterResult } from './use-map-actions';
import { PinCard } from './pin-card';
import { samplePins } from './sample-pins';
import { LOAD_TIMEOUT_MS } from './use-map-load';

// The mocked components run only at render time, after these exist.
const mockUseImperativeHandle = useImperativeHandle;
const mockCamera = { jumpTo: jest.fn(), easeTo: jest.fn() };
type MapEvents = {
  readonly onDidFinishRenderingMapFully: () => void;
  readonly onDidFailLoadingMap: () => void;
};
const mockMap: { events?: MapEvents; start?: unknown } = {};
const mockMapView = { queryRenderedFeatures: jest.fn<Promise<GeoJSON.Feature[]>, [unknown]>() };
const mockSource = { getClusterExpansionZoom: jest.fn<Promise<number>, [number]>() };
/** The parts of the press event the map code reads. */
type Press = { readonly nativeEvent: PressEventWithFeatures; readonly stopPropagation: () => void };
const mockPress: { current?: (event: Press) => void } = {};

// The kit's slider loads the gesture library, which starts native work these tests cannot do.
// Nothing here uses gestures.
jest.mock('react-native-gesture-handler', () => ({}));

jest.mock('@maplibre/maplibre-react-native', () => ({
  Map: ({
    children,
    ref,
    ...events
  }: MapEvents & { readonly children: ReactNode; readonly ref: Ref<typeof mockMapView> }) => {
    mockUseImperativeHandle(ref, () => mockMapView);
    mockMap.events = events;
    return children;
  },
  Camera: ({
    ref,
    initialViewState,
  }: {
    readonly ref: Ref<typeof mockCamera>;
    readonly initialViewState: unknown;
  }) => {
    mockUseImperativeHandle(ref, () => mockCamera);
    mockMap.start = initialViewState;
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
    <I18nextProvider i18n={createTranslator('en')}>
      <ToastProvider>{element}</ToastProvider>
    </I18nextProvider>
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
    await tap({ cluster: true, cluster_id: 3, point_count: 12 });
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
    await tap({ cluster: true, cluster_id: 3, point_count: 12 });
    expect(mockCamera.easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 16 }));
  });

  it('starts a fresh map at the new city when it changes', async () => {
    const view = await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
    );
    expect(mockMap.start).toEqual({ center: CITIES.slemani.center, zoom: CITIES.slemani.zoom });
    await view.rerender(
      inApp(
        <CityMap city={CITIES.erbil} pins={pins} selectedId={undefined} onSelect={jest.fn()} />,
      ),
    );
    expect(mockMap.start).toEqual({ center: CITIES.erbil.center, zoom: CITIES.erbil.zoom });
  });
});

describe('CityMap team controls', () => {
  const feature = (properties: GeoJSON.GeoJsonProperties, lngLat: [number, number]) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: lngLat },
    properties,
  });

  const showWithHandle = async (onSelect = jest.fn(), onClusterOpen = jest.fn()) => {
    const handle = createRef<CityMapHandle>();
    await show(
      <CityMap
        ref={handle}
        city={CITIES.erbil}
        pins={pins}
        selectedId={undefined}
        onSelect={onSelect}
        onClusterOpen={onClusterOpen}
      />,
    );
    return handle;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('opens the biggest cluster on screen the way a tap does', async () => {
    mockSource.getClusterExpansionZoom.mockResolvedValue(13);
    mockMapView.queryRenderedFeatures.mockResolvedValue([
      feature({ cluster: true, cluster_id: 1, point_count: 8 }, [44.0, 36.2]),
      feature({ cluster: true, cluster_id: 2, point_count: 90 }, [44.1, 36.3]),
    ]);
    const onClusterOpen = jest.fn();
    const handle = await showWithHandle(jest.fn(), onClusterOpen);
    let result: ClusterResult | undefined;
    await act(async () => {
      result = await handle.current?.openLargestCluster();
    });
    expect(result).toBe('opened');
    expect(mockMapView.queryRenderedFeatures).toHaveBeenCalledWith({ layers: ['cluster'] });
    expect(mockSource.getClusterExpansionZoom).toHaveBeenCalledWith(2);
    expect(mockCamera.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [44.1, 36.3], zoom: 13 }),
    );
    expect(onClusterOpen).toHaveBeenCalledWith({ count: 90, zoom: 13 });
  });

  it('says so when there is no cluster to open', async () => {
    mockMapView.queryRenderedFeatures.mockResolvedValue([]);
    const handle = await showWithHandle();
    let result: ClusterResult | undefined;
    await act(async () => {
      result = await handle.current?.openLargestCluster();
    });
    expect(result).toBe('none');
    expect(mockCamera.easeTo).not.toHaveBeenCalled();
  });

  it('counts a map that cannot say what it shows as showing no cluster', async () => {
    mockMapView.queryRenderedFeatures.mockRejectedValue(new Error('not ready'));
    const handle = await showWithHandle();
    let result: ClusterResult | undefined;
    await act(async () => {
      result = await handle.current?.openLargestCluster();
    });
    expect(result).toBe('none');
  });

  it('drops an answer that comes after the map has closed', async () => {
    let answer: (zoom: number) => void = () => undefined;
    mockSource.getClusterExpansionZoom.mockReturnValue(
      new Promise<number>((resolve) => {
        answer = resolve;
      }),
    );
    mockMapView.queryRenderedFeatures.mockResolvedValue([
      feature({ cluster: true, cluster_id: 3, point_count: 12 }, [44.0, 36.2]),
    ]);
    const onClusterOpen = jest.fn();
    const handle = await showWithHandle(jest.fn(), onClusterOpen);
    const opening = handle.current?.openLargestCluster();
    await act(async () => {
      await Promise.resolve();
    });
    await screen.unmount();
    answer(13);
    expect(await opening).toBe('stale');
    expect(onClusterOpen).not.toHaveBeenCalled();
    expect(mockCamera.easeTo).not.toHaveBeenCalled();
  });

  it('shows one house close up and selects it', async () => {
    const onSelect = jest.fn();
    const handle = await showWithHandle(onSelect);
    const [pin] = pins;
    if (!pin) throw new Error('no sample pin');
    await act(async () => {
      handle.current?.showPin(pin);
      await Promise.resolve();
    });
    expect(onSelect).toHaveBeenCalledWith(pin.id);
    expect(mockCamera.easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: pin.lngLat, zoom: 16 }),
    );
  });
});

describe('CityMap loading', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const showMap = () =>
    show(<CityMap city={CITIES.erbil} pins={pins} selectedId={undefined} onSelect={jest.fn()} />);

  it('offers a retry when the map fails, and starts it again', async () => {
    await showMap();
    await act(async () => {
      mockMap.events?.onDidFailLoadingMap();
      await Promise.resolve();
    });
    expect(screen.queryByText(/OpenStreetMap/)).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
  });

  it('offers a retry over a slow map, and keeps the map underneath', async () => {
    await showMap();
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS);
      await Promise.resolve();
    });
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
  });

  it('removes the retry when a slow map finishes drawing after all', async () => {
    await showMap();
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS);
      await Promise.resolve();
    });
    await act(async () => {
      mockMap.events?.onDidFinishRenderingMapFully();
      await Promise.resolve();
    });
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.getByText(/OpenStreetMap/)).toBeTruthy();
  });

  it('keeps a drawn map, however long it stays open', async () => {
    await showMap();
    await act(async () => {
      mockMap.events?.onDidFinishRenderingMapFully();
      await Promise.resolve();
    });
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS * 2);
      await Promise.resolve();
    });
    expect(screen.queryByText('Try again')).toBeNull();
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
