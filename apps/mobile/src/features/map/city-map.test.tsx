import type { PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createTranslator } from '@uplink/i18n/messages';
import { createRef, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/ui';
import { CityMap } from './city-map';
import type { City, PricePin } from './shapes';
import type { CityMapHandle, ClusterResult } from './use-map-actions';
import { LOAD_TIMEOUT_MS } from './use-map-load';

// The mocked components run only at render time, after these exist.
const mockUseImperativeHandle = useImperativeHandle;
const mockCamera = { jumpTo: jest.fn(), easeTo: jest.fn() };
type MapEvents = {
  readonly onPress: () => void;
  readonly onDidFinishRenderingMapFully: () => void;
  readonly onDidFailLoadingMap: () => void;
  readonly onRegionDidChange: (event: {
    readonly nativeEvent: { readonly bounds: readonly number[]; readonly userInteraction: boolean };
  }) => void;
};
const mockMap: { events?: MapEvents; start?: unknown } = {};
const mockMapView = {
  queryRenderedFeatures: jest.fn<Promise<GeoJSON.Feature[]>, [unknown]>(),
  getZoom: jest.fn<Promise<number>, []>(),
};
const mockSource = {
  getClusterExpansionZoom: jest.fn<Promise<number>, [number]>(),
  getClusterLeaves: jest.fn<Promise<GeoJSON.Feature[]>, [number, number, number]>(),
};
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
    // Lets the questions to the map finish.
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
  return stopPropagation;
};

const CITIES = {
  slemani: { id: 'slemani', center: [45.43, 35.56], zoom: 12, bounds: [45.2, 35.4, 45.6, 35.7] },
  erbil: { id: 'erbil', center: [44.01, 36.19], zoom: 11.6, bounds: [43.8, 36, 44.2, 36.3] },
} as const satisfies Record<string, City>;

const pins = Array.from({ length: 5 }, (_, index): PricePin => ({
  id: `slemani-${String(index)}`,
  lngLat: [45.4 + index / 100, 35.5],
  precision: 'exact',
  price: { amount: 12_000_000, currency: 'USD' },
}));

describe('CityMap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSource.getClusterLeaves.mockResolvedValue([]);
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

  const leaf = (id: string, coordinates: [number, number]): GeoJSON.Feature => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: { id },
  });

  it('selects a house of a cluster that no zoom can open, and stays where it is', async () => {
    mockSource.getClusterExpansionZoom.mockResolvedValue(16);
    mockSource.getClusterLeaves.mockResolvedValue([
      leaf('slemani-1', [45.4, 35.5]),
      leaf('slemani-2', [45.4, 35.5]),
    ]);
    const onSelect = jest.fn();
    await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={onSelect} />,
    );
    await tap({ cluster: true, cluster_id: 3, point_count: 2 });
    expect(mockSource.getClusterLeaves).toHaveBeenCalledWith(3, 2, 0);
    expect(onSelect).toHaveBeenLastCalledWith('slemani-1');
    expect(mockCamera.easeTo).not.toHaveBeenCalled();
  });

  it('zooms all the way when the houses only stand close together', async () => {
    mockSource.getClusterExpansionZoom.mockResolvedValue(16);
    mockSource.getClusterLeaves.mockResolvedValue([
      leaf('slemani-1', [45.4, 35.5]),
      leaf('slemani-2', [45.4001, 35.5]),
    ]);
    const onSelect = jest.fn();
    await show(
      <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={onSelect} />,
    );
    await tap({ cluster: true, cluster_id: 3, point_count: 2 });
    expect(onSelect).toHaveBeenLastCalledWith(undefined);
    expect(mockCamera.easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 16 }));
  });

  describe('a cluster answer that comes late', () => {
    /** Taps a cluster, does something else, and only then lets the map answer. */
    const answerAfter = async (
      meanwhile: (view: Awaited<ReturnType<typeof show>>, onSelect: jest.Mock) => Promise<unknown>,
      zoom = 16,
    ) => {
      let answer: (zoom: number) => void = () => undefined;
      mockSource.getClusterExpansionZoom.mockReturnValueOnce(
        new Promise<number>((resolve) => {
          answer = resolve;
        }),
      );
      mockSource.getClusterLeaves.mockResolvedValue([
        leaf('slemani-1', [45.4, 35.5]),
        leaf('slemani-2', [45.4, 35.5]),
      ]);
      const onSelect = jest.fn();
      const view = await show(
        <CityMap city={CITIES.slemani} pins={pins} selectedId={undefined} onSelect={onSelect} />,
      );
      await tap({ cluster: true, cluster_id: 3, point_count: 2 });
      await meanwhile(view, onSelect);
      onSelect.mockClear();
      mockCamera.easeTo.mockClear();
      await act(async () => {
        answer(zoom);
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });
      return onSelect;
    };

    it.each([
      ['opens a house', 16],
      ['moves the map', 14],
    ])('is dropped after a tap on a pin, when it %s', async (_, zoom) => {
      const onSelect = await answerAfter(() => tap({ id: 'slemani-4' }), zoom);
      expect(onSelect).not.toHaveBeenCalled();
      expect(mockCamera.easeTo).not.toHaveBeenCalled();
    });

    it('is dropped after a tap on the map', async () => {
      const onSelect = await answerAfter(async (_, selected) => {
        await act(async () => {
          mockMap.events?.onPress();
          await Promise.resolve();
        });
        expect(selected).toHaveBeenLastCalledWith(undefined);
      });
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('is dropped after a tap on another cluster', async () => {
      const onSelect = await answerAfter(async () => {
        mockSource.getClusterExpansionZoom.mockResolvedValueOnce(13);
        await tap({ cluster: true, cluster_id: 4, point_count: 5 });
        expect(mockCamera.easeTo).toHaveBeenCalledTimes(1);
      });
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('is dropped when the map got new pins', async () => {
      const onSelect = await answerAfter((view, selected) =>
        view.rerender(
          inApp(
            <CityMap
              city={CITIES.slemani}
              pins={pins.slice(0, 2)}
              selectedId={undefined}
              onSelect={selected}
            />,
          ),
        ),
      );
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('is dropped when another card was opened or closed meanwhile', async () => {
      const onSelect = await answerAfter((view, selected) =>
        view.rerender(
          inApp(
            <CityMap
              city={CITIES.slemani}
              pins={pins}
              selectedId="slemani-4"
              onSelect={selected}
            />,
          ),
        ),
      );
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('still counts when the map only drew again', async () => {
      const onSelect = await answerAfter((view, selected) =>
        view.rerender(
          inApp(
            <CityMap
              city={CITIES.slemani}
              pins={pins}
              selectedId={undefined}
              onSelect={selected}
            />,
          ),
        ),
      );
      expect(onSelect).toHaveBeenLastCalledWith('slemani-1');
    });
  });

  describe('a tap inside a soft circle', () => {
    const soft = { id: 'slemani-2', precision: 'approximate', radius: 19.3 };
    const tapSoft = async (zoom: number, selectedId: string | undefined) => {
      mockMapView.getZoom.mockResolvedValue(zoom);
      const onSelect = jest.fn();
      await show(
        <CityMap city={CITIES.slemani} pins={pins} selectedId={selectedId} onSelect={onSelect} />,
      );
      await tap(soft);
      return onSelect;
    };

    it('closes the open card when the circle is wider than the screen', async () => {
      expect(await tapSoft(17, 'slemani-2')).toHaveBeenLastCalledWith(undefined);
    });

    it('opens the house when no card is open', async () => {
      expect(await tapSoft(17, undefined)).toHaveBeenLastCalledWith('slemani-2');
    });

    it('goes from one house to another while the circles are small', async () => {
      expect(await tapSoft(13, 'slemani-1')).toHaveBeenLastCalledWith('slemani-2');
    });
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

describe('CityMap moves', () => {
  it('opens where it is told, and on the whole city otherwise', async () => {
    const start = { center: [45.5, 35.6] as [number, number], zoom: 14 };
    await show(
      <CityMap
        city={CITIES.slemani}
        pins={pins}
        selectedId={undefined}
        onSelect={jest.fn()}
        start={start}
      />,
    );
    expect(mockMap.start).toEqual(start);
  });

  it('tells what it shows after every move, and whether it was by hand', async () => {
    const onMove = jest.fn();
    await show(
      <CityMap
        city={CITIES.slemani}
        pins={pins}
        selectedId={undefined}
        onSelect={jest.fn()}
        onMove={onMove}
      />,
    );
    const bounds = [45.4, 35.5, 45.5, 35.6];
    mockMap.events?.onRegionDidChange({ nativeEvent: { bounds, userInteraction: false } });
    expect(onMove).toHaveBeenLastCalledWith(bounds, false);
    mockMap.events?.onRegionDidChange({ nativeEvent: { bounds, userInteraction: true } });
    expect(onMove).toHaveBeenLastCalledWith(bounds, true);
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

  const showMap = (onRestart = jest.fn()) =>
    show(
      <CityMap
        city={CITIES.erbil}
        pins={pins}
        selectedId={undefined}
        onSelect={jest.fn()}
        onRestart={onRestart}
      />,
    );

  it('says when a map that failed or was slow is thrown away', async () => {
    const onRestart = jest.fn();
    await showMap(onRestart);
    await act(async () => {
      mockMap.events?.onDidFailLoadingMap();
      await Promise.resolve();
    });
    expect(onRestart).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Try again'));
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS);
      await Promise.resolve();
    });
    onRestart.mockClear();
    await fireEvent.press(screen.getByText('Try again'));
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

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
