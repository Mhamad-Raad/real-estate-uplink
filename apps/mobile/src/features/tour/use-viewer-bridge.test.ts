import {
  encodeTourMessage,
  parseTourCommand,
  type Tour,
  type TourCommand,
  type TourEvent,
} from '@uplink/contracts';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useViewerBridge, type PageHandle, type ViewerBridgeInput } from './use-viewer-bridge';

const room = (id: string, to: string) => ({
  id,
  name: id,
  initialView: { yaw: 0, pitch: 0 },
  tiles: {
    baseUrl: `https://media.example.com/${id}/base.jpg`,
    tilesUrl: `https://media.example.com/${id}/tiles`,
    levels: [{ width: 4096, cols: 8, rows: 4 }],
  },
  links: [{ to, yaw: 1, pitch: 0 }],
  hotspots: [],
});
const makeTour = (): Tour => ({
  startSceneId: 'hall',
  scenes: [room('hall', 'kitchen'), room('kitchen', 'hall')],
});

const SCRIPT = /^window\.uplinkTour && window\.uplinkTour\.receive\((.*)\); true;$/s;

/** The commands the page was sent, read back from the scripts. */
const sentTo = (scripts: readonly string[]): TourCommand[] =>
  scripts.map((script) => {
    const literal = SCRIPT.exec(script)?.[1];
    if (literal === undefined) throw new Error(`Not a command script: ${script}`);
    const parsed = parseTourCommand(JSON.parse(literal) as string);
    if (!parsed.ok) throw new Error(parsed.reason);
    return parsed.message;
  });

const message = (event: TourEvent) => ({ nativeEvent: { data: encodeTourMessage(event) } });

const setUp = async (extra: Partial<ViewerBridgeInput> = {}) => {
  const inject: string[] = [];
  const page: { current: PageHandle | null } = {
    current: {
      injectJavaScript: (script) => {
        inject.push(script);
      },
    },
  };
  const heard = {
    scenes: [] as string[],
    errors: [] as string[][],
    restarts: [] as string[],
    gyroscope: [] as string[],
    lowMemory: 0,
  };
  const events = {
    onSceneChanged: (sceneId: string) => {
      heard.scenes.push(sceneId);
    },
    onError: (problem: string, detail: string) => {
      heard.errors.push([problem, detail]);
    },
    onRestarted: (reason: string) => {
      heard.restarts.push(reason);
    },
    onGyroscope: (state: string) => {
      heard.gyroscope.push(state);
    },
    onLowMemory: () => {
      heard.lowMemory += 1;
    },
  };
  const initialProps: ViewerBridgeInput = {
    tour: makeTour(),
    locale: 'ckb',
    reduceMotion: false,
    ...events,
    ...extra,
  };
  const hook = await renderHook((props: ViewerBridgeInput) => useViewerBridge(props, page), {
    initialProps,
  });
  return { ...hook, inject, heard, initialProps };
};

describe('useViewerBridge', () => {
  it('loads the tour once the page is ready, not before', async () => {
    const { result, inject } = await setUp();
    expect(inject).toEqual([]);
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    expect(sentTo(inject)).toMatchObject([
      { type: 'load', locale: 'ckb', options: { lowMemory: false, reduceMotion: false } },
    ]);
  });

  it('passes scene changes on and sends room changes', async () => {
    const { result, inject, heard } = await setUp();
    await act(() => {
      result.current.onMessage(message({ type: 'sceneChanged', sceneId: 'kitchen' }));
      result.current.goToScene('hall');
    });
    expect(heard.scenes).toEqual(['kitchen']);
    expect(sentTo(inject)).toEqual([{ type: 'goToScene', sceneId: 'hall' }]);
  });

  it.each([
    { name: 'a new tour', change: { tour: makeTour() }, sent: {} },
    { name: 'a new language', change: { locale: 'en' as const }, sent: { locale: 'en' } },
    {
      name: 'Reduce Motion',
      change: { reduceMotion: true },
      sent: { options: { reduceMotion: true } },
    },
  ])('loads the page again after $name', async ({ change, sent }) => {
    const { result, rerender, inject, initialProps } = await setUp();
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    await rerender(initialProps);
    expect(sentTo(inject)).toHaveLength(1);
    await rerender({ ...initialProps, ...change });
    expect(sentTo(inject)).toHaveLength(2);
    expect(sentTo(inject)[1]).toMatchObject({ type: 'load', ...sent });
  });
});

describe('useViewerBridge extras', () => {
  const file = {
    url: 'https://media.example.com/hall/base.jpg',
    data: 'data:image/jpeg;base64,/9j/',
  };

  it('hands the page its local files before every load', async () => {
    const { result, inject } = await setUp({ localFiles: [file] });
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
      result.current.onProcessGone();
    });
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    expect(sentTo(inject).map(({ type }) => type)).toEqual([
      'localFile',
      'load',
      'localFile',
      'load',
    ]);
    expect(sentTo(inject)[0]).toEqual({ type: 'localFile', ...file });
  });

  it('sends the files once per page, not again for a new language', async () => {
    // TourView keeps the same list for the same tour.
    const { result, rerender, inject, initialProps } = await setUp({ localFiles: [file] });
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    await rerender({ ...initialProps, locale: 'en' });
    expect(sentTo(inject).map(({ type }) => type)).toEqual(['localFile', 'load', 'load']);
  });

  it('turns the gyroscope on and passes the answer on', async () => {
    const { result, inject, heard } = await setUp();
    await act(() => {
      result.current.setGyroscope(true);
      result.current.onMessage(message({ type: 'gyroscope', state: 'denied' }));
    });
    expect(sentTo(inject)).toEqual([{ type: 'gyroscope', isOn: true }]);
    expect(heard.gyroscope).toEqual(['denied']);
  });
});

describe('useViewerBridge on a memory warning', () => {
  it('switches the page to small tiles and tells the screen, the first time only', async () => {
    let warn = () => undefined;
    // Only the next listener: the bridge adds one, and other tests keep the usual one.
    jest.spyOn(AppState, 'addEventListener').mockImplementationOnce((_type, listener) => {
      warn = () => {
        listener('active');
      };
      return { remove: () => undefined };
    });
    const { inject, heard } = await setUp();
    await act(() => {
      warn();
      warn();
    });
    expect(sentTo(inject)).toEqual([{ type: 'memoryWarning' }]);
    expect(heard.lowMemory).toBe(1);
  });
});

describe('useViewerBridge after the page died', () => {
  it('starts a new page in the same room with small tiles', async () => {
    const { result, rerender, inject, heard, initialProps } = await setUp();
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
      result.current.onMessage(message({ type: 'sceneChanged', sceneId: 'kitchen' }));
      result.current.onMessage(message({ type: 'error', code: 'contextLost' }));
    });
    expect(result.current.generation).toBe(1);
    expect(heard.restarts).toEqual(['contextLost']);

    // The old page is forgotten: a change waits for the new page to be ready.
    await rerender({ ...initialProps, reduceMotion: true });
    expect(sentTo(inject)).toHaveLength(1);
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    expect(sentTo(inject)[1]).toMatchObject({
      type: 'load',
      sceneId: 'kitchen',
      options: { lowMemory: true, reduceMotion: true },
    });
  });

  it('gives up when the page dies three times within the window', async () => {
    const { result, heard } = await setUp();
    await act(() => {
      result.current.onMessage(message({ type: 'error', code: 'contextLost' }));
      result.current.onProcessGone();
    });
    expect(result.current).toMatchObject({ generation: 2, hasStopped: false });
    await act(() => {
      result.current.onMessage(message({ type: 'error', code: 'contextLost' }));
    });
    expect(result.current).toMatchObject({ generation: 2, hasStopped: true });
    expect(heard.errors.map(([problem]) => problem)).toEqual(['stopped']);
    expect(heard.restarts).toEqual(['contextLost', 'processGone']);
    expect(heard.lowMemory).toBe(1);
  });

  it('tries again in the same room with small tiles, and counts dead pages afresh', async () => {
    const { result, inject, heard } = await setUp();
    const die = () =>
      act(() => {
        result.current.onProcessGone();
      });
    await act(() => {
      result.current.onMessage(message({ type: 'sceneChanged', sceneId: 'kitchen' }));
    });
    await die();
    await die();
    await die();
    expect(result.current.hasStopped).toBe(true);
    await act(() => {
      result.current.retry();
    });
    expect(result.current).toMatchObject({ generation: 3, hasStopped: false });
    await act(() => {
      result.current.onMessage(message({ type: 'ready' }));
    });
    expect(sentTo(inject)).toMatchObject([
      { type: 'load', sceneId: 'kitchen', options: { lowMemory: true } },
    ]);
    await die();
    expect(result.current).toMatchObject({ generation: 4, hasStopped: false });
    expect(heard.lowMemory).toBe(1);
  });

  it('reports page errors and unreadable messages', async () => {
    const { result, heard } = await setUp();
    await act(() => {
      result.current.onMessage(message({ type: 'error', code: 'panorama', detail: 'Tile 0_0' }));
      result.current.onMessage({ nativeEvent: { data: 'not json' } });
    });
    expect(heard.errors[0]).toEqual(['panorama', 'Tile 0_0']);
    expect(heard.errors[1]?.[0]).toBe('message');
  });
});
