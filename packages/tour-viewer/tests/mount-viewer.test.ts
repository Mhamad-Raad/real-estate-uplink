// @vitest-environment jsdom
import type { GyroscopeState } from '@uplink/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountTourViewer } from '../src/viewer.ts';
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

const mount = () => {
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
    { tour: sampleTour, options: { lowMemory: false, reduceMotion: false } },
    {
      onSceneChanging: (id) => heard.changing.push(id),
      onSceneChanged: (id) => heard.scenes.push(id),
      onHotspotTapped: () => undefined,
      onError: (code) => heard.errors.push(code),
      onGyroscope: (state) => heard.gyroscope.push(state),
    },
  );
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
  return { viewer, page, heard, loading, arrive, tapDoor };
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
  // As on an iPhone where the visitor allowed motion access.
  vi.stubGlobal('DeviceOrientationEvent', { requestPermission: () => Promise.resolve('granted') });
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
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

describe('mountTourViewer changing rooms', () => {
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
});
