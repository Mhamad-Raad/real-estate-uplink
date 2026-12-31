// @vitest-environment jsdom
import { Cache } from '@photo-sphere-viewer/core';
import type { GyroscopeState, ViewerOptions } from '@uplink/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRANSITION_MS } from '../src/transition.ts';
import { mountTourViewer, type TourViewer } from '../src/viewer.ts';
import { FakeViewer } from './fake-viewer.ts';
import { sampleTour } from './sample-tour.ts';

// Filled below: the fake is built on the library itself, so it cannot be made inside the mock.
const fake = vi.hoisted(() => ({ Viewer: undefined as typeof FakeViewer | undefined }));
vi.mock('@photo-sphere-viewer/core', async (importActual) => ({
  ...(await importActual<object>()),
  get Viewer() {
    return fake.Viewer;
  },
}));
// Markers draw into the panorama, which tests do not have.
vi.mock('@photo-sphere-viewer/markers-plugin', async () => {
  const { AbstractPlugin } = await import('@photo-sphere-viewer/core');
  class MarkersPlugin extends AbstractPlugin {
    static override readonly id = 'markers';
    readonly config = {};
    setMarkers = () => undefined;
    clearMarkers = () => undefined;
  }
  return { MarkersPlugin };
});

fake.Viewer = FakeViewer;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const mounted: TourViewer[] = [];

const mount = (options: Partial<ViewerOptions> = {}) => {
  const heard = {
    changing: [] as string[],
    scenes: [] as string[],
    errors: [] as string[],
    gyroscope: [] as GyroscopeState[],
  };
  const container = document.createElement('div');
  document.body.append(container);
  const viewer = mountTourViewer(
    container,
    { tour: sampleTour, options: { lowMemory: false, reduceMotion: false, ...options } },
    {
      onSceneChanging: (id) => heard.changing.push(id),
      onSceneChanged: (id) => heard.scenes.push(id),
      onHotspotTapped: () => undefined,
      onError: (code) => heard.errors.push(code),
      onGyroscope: (state) => heard.gyroscope.push(state),
    },
  );
  mounted.push(viewer);
  const page = FakeViewer.latest;
  if (!page) throw new Error('No viewer was made.');
  /** The room asked for last, by the address of its first image. */
  const loading = () => /\/(\w+)\/base/.exec(JSON.stringify(page.loads.at(-1)?.panorama))?.[1];
  const arrive = async () => {
    await settle();
    page.loads.at(-1)?.arrive();
    await settle();
  };
  const tapDoor = async () => {
    const door = container.querySelector<HTMLElement>('.uplink-door');
    if (!door) throw new Error('The room shows no door.');
    page.tap(door);
    await settle();
  };
  return { viewer, page, heard, container, loading, arrive, tapDoor };
};

/** In the hall, following the phone. */
const mountFollowing = async () => {
  const tour = mount();
  await tour.arrive();
  tour.viewer.setGyroscope(true);
  await settle();
  expect(tour.heard).toMatchObject({ scenes: ['hall'], errors: [], gyroscope: ['on'] });
  return tour;
};

beforeEach(() => {
  FakeViewer.inFlight.clear();
  // As on an iPhone where the visitor allowed motion access.
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission: () => Promise.resolve('granted') });
});
afterEach(() => {
  // A door still zooming would go on in the next test's frames.
  for (const viewer of mounted.splice(0)) viewer.destroy();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('mountTourViewer fetching rooms ahead', () => {
  it('fetches the first image of the room next door, but not when memory is short', async () => {
    const tour = mount();
    await tour.arrive();
    expect(tour.page.preloaded).toEqual(['https://media.example.com/kitchen/base.jpg']);
    const small = mount({ lowMemory: true });
    await small.arrive();
    expect(small.page.preloaded).toEqual([]);
  });
});

describe('mountTourViewer on a phone short of memory', () => {
  const rooms = ['one', 'two', 'three', 'four'];
  const visit = () => {
    Cache.items = {};
    for (const room of rooms) Cache.add(`${room}.jpg`, room, new Blob());
  };

  it('keeps the pictures of two rooms as soon as a room opens', async () => {
    const small = mount({ lowMemory: true });
    visit();
    await small.arrive();
    expect(Object.keys(Cache.items)).toHaveLength(2);
  });

  it('does so from the moment the phone runs short', async () => {
    const tour = mount();
    visit();
    await tour.arrive();
    expect(Object.keys(Cache.items)).toHaveLength(rooms.length);
    tour.viewer.switchToLowMemory();
    expect(Object.keys(Cache.items)).toHaveLength(2);
    visit();
    await tour.arrive();
    expect(Object.keys(Cache.items)).toHaveLength(2);
  });
});

describe('mountTourViewer following the phone', () => {
  it('keeps following through a door tapped with a finger', async () => {
    const { heard, arrive, tapDoor } = await mountFollowing();
    await tapDoor();
    await arrive();
    expect(heard).toMatchObject({
      scenes: ['hall', 'kitchen'],
      errors: [],
      gyroscope: ['on', 'on'],
    });
  });

  it('keeps following when the room is loaded again with small tiles', async () => {
    const { viewer, heard, arrive } = await mountFollowing();
    viewer.switchToLowMemory();
    await arrive();
    expect(heard.gyroscope).toEqual(['on', 'on']);
  });

  it('stops after a drag', async () => {
    const { page, heard } = await mountFollowing();
    await page.stopAll();
    expect(heard.gyroscope).toEqual(['on', 'off']);
  });

  it('stops after a drag while the next room loads', async () => {
    const { page, heard, arrive, tapDoor } = await mountFollowing();
    await tapDoor();
    await page.stopAll();
    await settle();
    expect(heard.gyroscope).toEqual(['on', 'off']);
    await arrive();
    expect(heard).toMatchObject({ scenes: ['hall', 'kitchen'], gyroscope: ['on', 'off'] });
  });

  it('stops after a drag that follows a failed room', async () => {
    const { page, heard, tapDoor } = await mountFollowing();
    // The library leaves this rejection to the page, which reports each failure once.
    const ignore = () => undefined;
    process.on('unhandledRejection', ignore);
    await tapDoor();
    page.loads.at(-1)?.fail(new Error('Tile 0_0'));
    await settle();
    process.off('unhandledRejection', ignore);
    expect(heard.errors).toEqual(['panorama']);
    await page.stopAll();
    expect(heard.gyroscope).toEqual(['on', 'off']);
  });
});

describe('mountTourViewer while the first image of the next room is still on its way', () => {
  /** In the hall, with the kitchen's door tapped and its first image not here yet. */
  const mountWaiting = async () => {
    const tour = mount();
    let finish: () => void = () => undefined;
    tour.page.preloading = new Promise((resolve) => {
      finish = resolve;
    });
    await tour.arrive();
    await tour.tapDoor();
    expect(tour.page.loads).toHaveLength(1);
    const finishPreload = async () => {
      finish();
      await settle();
    };
    return { ...tour, finishPreload };
  };

  it('tells the app at the tap which room is coming', async () => {
    const { heard, loading, arrive, finishPreload } = await mountWaiting();
    expect(heard).toMatchObject({ changing: ['kitchen'], scenes: ['hall'] });
    await finishPreload();
    expect(loading()).toBe('kitchen');
    await arrive();
    expect(heard).toMatchObject({ changing: ['kitchen'], scenes: ['hall', 'kitchen'] });
  });

  it('goes back to the room on screen', async () => {
    const { viewer, page, heard, loading, arrive, finishPreload } = await mountWaiting();
    viewer.goToScene('hall');
    await settle();
    expect(loading()).toBe('hall');
    await finishPreload();
    await arrive();
    expect(page.loads).toHaveLength(2);
    expect(heard).toMatchObject({ changing: ['kitchen', 'hall'], scenes: ['hall', 'hall'] });
  });

  it('keeps the tap through a memory warning', async () => {
    const { viewer, heard, loading, arrive, finishPreload } = await mountWaiting();
    viewer.switchToLowMemory();
    await finishPreload();
    expect(loading()).toBe('kitchen');
    await arrive();
    expect(heard).toMatchObject({ scenes: ['hall', 'kitchen'], errors: [] });
  });
});

describe('mountTourViewer taken away and put back', () => {
  it('opens the first room, and the one taken away stays silent', async () => {
    const first = mount();
    await settle();
    first.viewer.destroy();
    mounted.length = 0;
    const second = mount();
    await second.arrive();
    expect(second.heard).toMatchObject({ scenes: ['hall'], errors: [] });
    expect(first.heard).toMatchObject({ scenes: [], errors: [] });
    // One request that ended with the first viewer's, and one of its own.
    expect(second.page.loads).toHaveLength(2);
  });

  it('opens the first room again after going away on the way through a door', async () => {
    const first = mount();
    await first.arrive();
    await first.tapDoor();
    expect(first.loading()).toBe('kitchen');
    first.viewer.destroy();
    mounted.length = 0;
    const second = mount();
    await second.arrive();
    await second.tapDoor();
    await second.arrive();
    expect(second.heard).toMatchObject({ scenes: ['hall', 'kitchen'], errors: [] });
    expect(first.heard).toMatchObject({ scenes: ['hall'], errors: [] });
  });

  it('says once that the room it asked for again failed, and stops asking', async () => {
    const first = mount();
    await settle();
    first.viewer.destroy();
    mounted.length = 0;
    const { page, heard } = mount();
    await settle();
    expect(page.loads).toHaveLength(2);
    // The library leaves this rejection to the page, which reports each failure once.
    const ignore = () => undefined;
    process.on('unhandledRejection', ignore);
    page.loads.at(-1)?.fail(new Error('Tile 0_0'));
    await settle();
    process.off('unhandledRejection', ignore);
    expect(page.loads).toHaveLength(2);
    expect(heard).toMatchObject({ scenes: [], errors: ['panorama'] });
  });

  // An error nobody catches fails the run.
  it('goes quietly before its first room was even asked for', async () => {
    const { viewer, page, heard } = mount();
    viewer.destroy();
    mounted.length = 0;
    await settle();
    expect(page.loads).toHaveLength(0);
    expect(heard).toMatchObject({ scenes: [], errors: [] });
  });
});

describe('mountTourViewer changing rooms', () => {
  it('opens the first room with small tiles after a memory warning while it loads', async () => {
    const { viewer, page, heard, arrive } = mount();
    await settle();
    viewer.switchToLowMemory();
    await settle();
    await arrive();
    expect(heard).toMatchObject({ scenes: ['hall'], errors: [] });
    expect(page.loads.at(-1)?.panorama).toMatchObject({ levels: [{ width: 4096 }] });
  });

  it('opens a room asked for again while the one asked for in between loads', async () => {
    const { viewer, heard, loading, arrive } = mount();
    await arrive();
    viewer.goToScene('kitchen');
    await settle();
    viewer.goToScene('hall');
    viewer.goToScene('kitchen');
    await settle();
    expect(loading()).toBe('kitchen');
    await arrive();
    expect(heard.scenes.at(-1)).toBe('kitchen');
    expect(heard.errors).toEqual([]);
  });

  it('opens the room behind the tapped door after a memory warning on the way', async () => {
    const { viewer, heard, loading, arrive, tapDoor } = mount();
    await arrive();
    await tapDoor();
    viewer.switchToLowMemory();
    await settle();
    expect(loading()).toBe('kitchen');
    await arrive();
    expect(heard.scenes).toEqual(['hall', 'kitchen']);
  });

  it('goes back to the room on screen while another one loads, looking the same way', async () => {
    const { viewer, page, heard, loading, arrive } = mount();
    await arrive();
    viewer.goToScene('kitchen');
    await settle();
    expect(loading()).toBe('kitchen');
    viewer.goToScene('hall');
    await settle();
    expect(loading()).toBe('hall');
    expect(page.loads.at(-1)?.options.position).toEqual(page.position);
    await arrive();
    expect(heard).toMatchObject({ scenes: ['hall', 'hall'], errors: [], gyroscope: [] });
  });

  it('answers at once when asked for the room already open', async () => {
    const { viewer, page, heard, arrive } = mount();
    await arrive();
    viewer.goToScene('hall');
    await settle();
    expect(page.loads).toHaveLength(1);
    expect(heard.scenes).toEqual(['hall', 'hall']);
  });
});

describe('mountTourViewer zooming through a door', () => {
  /** The page's clock and its frames, moved by the test. */
  const fakeFrames = () => {
    let now = 0;
    let next = 0;
    const frames = new Map<number, FrameRequestCallback>();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      next += 1;
      frames.set(next, callback);
      return next;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    const draw = (after: number) => {
      now += after;
      const due = [...frames.values()];
      frames.clear();
      for (const callback of due) callback(now);
    };
    return { draw, waiting: () => frames.size };
  };

  /** In the hall, at the zoom the visitor chose. */
  const mountInHall = async (options?: Partial<ViewerOptions>, zoom = 0) => {
    const frames = fakeFrames();
    const tour = mount(options);
    await tour.arrive();
    tour.page.zoom(zoom);
    return { ...tour, ...frames };
  };

  /** Halfway into the kitchen, where the zoom is closest. */
  const mountHalfway = async (options?: Partial<ViewerOptions>, zoom = 0) => {
    const tour = await mountInHall(options, zoom);
    await tour.tapDoor();
    await tour.arrive();
    tour.draw(0);
    tour.draw(TRANSITION_MS / 2);
    return tour;
  };

  it('goes in and comes back to the zoom the visitor had', async () => {
    const { page, draw, waiting } = await mountHalfway({}, 20);
    expect(page.zoomLevel).toBeGreaterThan(40);
    draw(TRANSITION_MS / 2);
    expect(page.zoomLevel).toBe(20);
    expect(waiting()).toBe(0);
  });

  it('waits for the picture, so a room that fails leaves the zoom alone', async () => {
    const { page, heard, draw, waiting, tapDoor } = await mountInHall();
    const ignore = () => undefined;
    process.on('unhandledRejection', ignore);
    await tapDoor();
    draw(100);
    expect(page.zoomLevel).toBe(0);
    page.loads.at(-1)?.fail(new Error('Tile 0_0'));
    await settle();
    process.off('unhandledRejection', ignore);
    expect(heard.errors).toEqual(['panorama']);
    expect(waiting()).toBe(0);
  });

  it('is back out when a newer change cuts it short, even if that one fails', async () => {
    const { viewer, page, waiting } = await mountHalfway();
    viewer.goToScene('hall');
    await settle();
    expect(page.zoomLevel).toBe(0);
    page.loads.at(-1)?.fail(new Error('Tile 0_0'));
    await settle();
    expect(page.zoomLevel).toBe(0);
    expect(waiting()).toBe(0);
  });

  it('ends at the first zoom when another door is tapped on the way', async () => {
    const { page, arrive, tapDoor, draw } = await mountHalfway({}, 10);
    await tapDoor();
    await arrive();
    draw(0);
    draw(TRANSITION_MS / 2);
    expect(page.zoomLevel).toBeGreaterThan(30);
    draw(TRANSITION_MS / 2);
    expect(page.zoomLevel).toBe(10);
  });

  it('leaves the zoom to a visitor who pinches on the way', async () => {
    const { page, draw, waiting } = await mountHalfway();
    page.zoom(60);
    draw(16);
    expect(page.zoomLevel).toBe(60);
    expect(waiting()).toBe(0);
  });

  it('keeps following the phone', async () => {
    const { viewer, page, heard, arrive, tapDoor, draw } = await mountInHall();
    viewer.setGyroscope(true);
    await settle();
    await tapDoor();
    await arrive();
    draw(0);
    draw(TRANSITION_MS / 2);
    expect(page.zoomLevel).toBeGreaterThan(0);
    draw(TRANSITION_MS / 2);
    await settle();
    expect(heard.gyroscope).toEqual(['on', 'on']);
  });

  it('goes back at once on a memory warning, and does not zoom after it', async () => {
    const { viewer, page, arrive, tapDoor, waiting } = await mountHalfway();
    viewer.switchToLowMemory();
    expect(page.zoomLevel).toBe(0);
    await arrive();
    await tapDoor();
    await arrive();
    expect(waiting()).toBe(0);
  });

  it('stops when the viewer is taken away', async () => {
    const { viewer, waiting } = await mountHalfway();
    viewer.destroy();
    expect(waiting()).toBe(0);
    mounted.length = 0;
  });

  it.each([{ reduceMotion: true }, { lowMemory: true }])(
    'does not zoom with %o',
    async (option) => {
      const { page, waiting } = await mountHalfway(option);
      expect(page.zoomLevel).toBe(0);
      expect(waiting()).toBe(0);
    },
  );

  it('does not zoom to a room picked from the list', async () => {
    const { viewer, page, arrive, waiting } = await mountInHall();
    viewer.goToScene('kitchen');
    await arrive();
    expect(page.loads).toHaveLength(2);
    expect(waiting()).toBe(0);
  });
});

describe('mountTourViewer drawing a room', () => {
  /** The hall's picture is loaded, but the phone has not drawn it yet. */
  const mountUndrawn = async () => {
    const tour = mount();
    tour.page.isDrawing = false;
    await tour.arrive();
    return tour;
  };

  it('says the room is open only once it is drawn', async () => {
    const { page, heard } = await mountUndrawn();
    expect(heard.scenes).toEqual([]);
    page.resumeDrawing();
    expect(heard.scenes).toEqual(['hall']);
    page.needsUpdate();
    await settle();
    expect(heard.scenes).toEqual(['hall']);
  });

  it('answers once when asked for a room that is not drawn yet', async () => {
    const { viewer, page, heard } = await mountUndrawn();
    viewer.goToScene('hall');
    expect(heard.scenes).toEqual([]);
    page.resumeDrawing();
    await settle();
    expect(heard.scenes).toEqual(['hall']);
  });

  it('does not say a room is open when the visitor already left for the next one', async () => {
    const { page, heard, arrive, tapDoor } = await mountUndrawn();
    await tapDoor();
    page.resumeDrawing();
    await settle();
    expect(heard).toMatchObject({ changing: ['kitchen'], scenes: [] });
    await arrive();
    expect(heard.scenes).toEqual(['kitchen']);
  });

  it('leaves the failure on screen when the next room fails before the first is drawn', async () => {
    const { page, heard, tapDoor } = await mountUndrawn();
    const ignore = () => undefined;
    process.on('unhandledRejection', ignore);
    await tapDoor();
    page.loads.at(-1)?.fail(new Error('Tile 0_0'));
    await settle();
    process.off('unhandledRejection', ignore);
    page.resumeDrawing();
    await settle();
    expect(heard).toMatchObject({ scenes: [], errors: ['panorama'] });
  });

  it.each(['webglcontextlost', 'webglcontextrestored'])(
    'never says a room is open once the drawing is lost, up to its %s',
    async (last) => {
      const { page, heard, container } = await mountUndrawn();
      const canvas = document.createElement('canvas');
      container.append(canvas);
      canvas.dispatchEvent(new Event('webglcontextlost'));
      if (last !== 'webglcontextlost') canvas.dispatchEvent(new Event(last));
      page.resumeDrawing();
      await settle();
      expect(heard.scenes).toEqual([]);
    },
  );

  it('says nothing of a room asked for or reached while the drawing is lost', async () => {
    const { viewer, heard, arrive, tapDoor, container } = mount();
    const canvas = document.createElement('canvas');
    container.append(canvas);
    await arrive();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    viewer.goToScene('hall');
    await settle();
    await tapDoor();
    await arrive();
    expect(heard.scenes).toEqual(['hall']);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    viewer.goToScene('kitchen');
    await settle();
    expect(heard.scenes).toEqual(['hall', 'kitchen']);
  });
});
