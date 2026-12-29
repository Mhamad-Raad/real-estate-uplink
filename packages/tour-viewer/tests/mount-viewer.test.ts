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
  expect(tour.heard).toEqual({ scenes: ['hall'], errors: [], gyroscope: ['on'] });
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
    expect(heard).toEqual({ scenes: ['hall', 'kitchen'], errors: [], gyroscope: ['on', 'on'] });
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
    expect(heard).toEqual({ scenes: ['hall', 'hall'], errors: [], gyroscope: [] });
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
