import { Viewer } from '@photo-sphere-viewer/core';
import { EquirectangularTilesAdapter } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { VirtualTourPlugin, type VirtualTourNode } from '@photo-sphere-viewer/virtual-tour-plugin';
import type { GyroscopeState, Tour, TourErrorCode, ViewerOptions } from '@uplink/contracts';
import { PANORAMA_COLOR } from './colors.ts';
import { createDoorZoom } from './door-zoom.ts';
import { doorElement, doorSceneId, doorSize, hotspotElement } from './elements.ts';
import { followGyroscope } from './gyroscope.ts';
import { NO_LOCAL_FILES, type LocalFiles } from './local-files.ts';
import { toNodes } from './nodes.ts';
import { forgetRoomOnItsWay, keepNewestLoad } from './steady-loading.ts';
import { transitionFor, zoomsThrough } from './transition.ts';

export type TourViewerEvents = {
  /** A room is on its way. Only for a page that shows a loader; the dashboard preview does not. */
  readonly onSceneChanging?: (sceneId: string) => void;
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped: (sceneId: string, hotspotId: string) => void;
  readonly onError: (code: TourErrorCode, detail: string) => void;
  /** Only for a page that offers the gyroscope; the dashboard preview does not. */
  readonly onGyroscope?: (state: GyroscopeState) => void;
};

export type TourViewerSetup = {
  readonly tour: Tour;
  readonly sceneId?: string | undefined;
  readonly options: ViewerOptions;
  /** Images the app gave the page itself, used instead of their URLs. */
  readonly files?: Pick<LocalFiles, 'resolve'>;
};

export type TourViewer = {
  readonly goToScene: (sceneId: string) => void;
  /** Follows the phone's movement, or stops. The answer comes through `onGyroscope`. */
  readonly setGyroscope: (isOn: boolean) => void;
  /** Reloads the room with smaller tiles. Stays on for the rest of the tour. */
  readonly switchToLowMemory: () => void;
  readonly destroy: () => void;
};

/** The viewer draws with WebGL 2 and shows its own error page without it, so check first. */
export const webglSupport = () => {
  const canvas = () => document.createElement('canvas');
  // Each probe gives its drawing context back at once: phones allow only a few at a time.
  const release = (context: WebGLRenderingContext | WebGL2RenderingContext | null) => {
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  };
  const webgl2 = release(canvas().getContext('webgl2'));
  return { webgl2, webgl1: webgl2 || release(canvas().getContext('webgl')) };
};

/** A room change stopped by a newer one, as when a door is tapped during a change. Not a failure. */
export const isAbortError = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError';

const reportedErrors = new WeakSet<object>();

/**
 * True the first time an error is seen, false after. A failed room arrives as a panorama error,
 * as a rejected change and as an unhandled rejection; the app hears of it once.
 */
export const isFirstReport = (error: unknown) => {
  if (typeof error !== 'object' || error === null) return true;
  if (reportedErrors.has(error)) return false;
  reportedErrors.add(error);
  return true;
};

export const describeError = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

const createViewer = (
  container: HTMLElement,
  { tour, sceneId, options, files = NO_LOCAL_FILES }: TourViewerSetup,
  {
    onRoomChange,
    isLowMemory,
  }: {
    readonly onRoomChange: (sceneId: string, isZooming: boolean) => void;
    readonly isLowMemory: () => boolean;
  },
) => {
  const transition = transitionFor(tour, options);
  const names = new Map(tour.scenes.map(({ id, name }) => [id, name]));
  const nodes = toNodes(tour, options.lowMemory, hotspotElement, files);
  return new Viewer({
    container,
    adapter: EquirectangularTilesAdapter.withConfig({ baseBlur: true, showErrorTile: false }),
    navbar: false,
    loadingTxt: '',
    canvasBackground: PANORAMA_COLOR,
    defaultZoomLvl: 0,
    moveInertia: !options.reduceMotion,
    touchmoveTwoFingers: false,
    mousewheel: true,
    keyboard: false,
    plugins: [
      MarkersPlugin,
      // Roll tilts the room with the phone, which is hard to read and can make people dizzy.
      GyroscopePlugin.withConfig({ roll: false }),
      VirtualTourPlugin.withConfig({
        dataMode: 'client',
        positionMode: 'manual',
        renderMode: '2d',
        nodes,
        startNodeId: sceneId ?? tour.startSceneId,
        preload: true,
        showLinkTooltip: false,
        arrowStyle: {
          element: ({ nodeId }) => doorElement(names.get(nodeId) ?? '', nodeId),
          size: doorSize,
        },
        // Asked for every change (door, app or new nodes) just before the room loads.
        transitionOptions: (to, from, link) => {
          const isZooming = zoomsThrough(link, { ...options, lowMemory: isLowMemory() });
          onRoomChange(to.id, isZooming);
          return transition(to, from, link, isZooming);
        },
      }),
    ],
  });
};

const prepare = (container: HTMLElement, { reduceMotion }: ViewerOptions) => {
  // Doors are placed by position from the start edge, so the page stays left to right. Each
  // name picks its own direction.
  container.dir = 'ltr';
  container.classList.toggle('uplink-reduce-motion', reduceMotion);
};

/** A drag or a room change stops following the phone; only a drag ends it. */
const gyroscopeFor = (
  viewer: Viewer,
  isChangingRoom: () => boolean,
  { onGyroscope }: Pick<TourViewerEvents, 'onGyroscope'>,
) => {
  const gyroscope = followGyroscope(
    viewer.getPlugin<GyroscopePlugin>(GyroscopePlugin),
    isChangingRoom,
    (state) => onGyroscope?.(state),
  );
  viewer.addEventListener('panorama-loaded', gyroscope.onPictureArrived);
  viewer
    .getPlugin<VirtualTourPlugin>(VirtualTourPlugin)
    .addEventListener('node-changed', gyroscope.onRoomChanged);
  return gyroscope.set;
};

/**
 * Where the visitor is and where they are going. The plugin has no current room before the first
 * one loads or after new nodes are set, so both are kept here.
 */
type Rooms = {
  /** The room last reached. */
  currentId: string;
  /** The room on its way, or null when none is. */
  pendingId: string | null;
  /** Notes the room on its way and tells the app. */
  readonly setOff: (sceneId: string) => void;
};

const createRooms = (
  startId: string,
  { onSceneChanging }: Pick<TourViewerEvents, 'onSceneChanging'>,
) => {
  const rooms: Rooms = {
    currentId: startId,
    pendingId: startId,
    setOff: (sceneId) => {
      rooms.pendingId = sceneId;
      onSceneChanging?.(sceneId);
    },
  };
  return rooms;
};

/**
 * A door tap is known here at once. The plugin first waits for the next room's first image, which on
 * a slow network is most of the change. The viewer's own `click` is used because it cancels a touch,
 * so the door itself gets no click from a finger.
 */
const onDoorTap = (viewer: Viewer, setOff: Rooms['setOff']) => {
  viewer.addEventListener('click', ({ data }) => {
    const sceneId = data.rightclick ? undefined : doorSceneId(data.target);
    if (sceneId !== undefined) setOff(sceneId);
  });
};

/**
 * Whether the phone took the drawing away, most often for memory. The library goes on saying that it
 * drew, onto nothing. The event does not bubble, so it is caught on its way down to the canvas.
 */
const watchDrawing = (container: HTMLElement, onLost: () => void) => {
  let isLost = false;
  const watch = new AbortController();
  const options = { capture: true, signal: watch.signal };
  container.addEventListener(
    'webglcontextlost',
    () => {
      isLost = true;
      onLost();
    },
    options,
  );
  container.addEventListener(
    'webglcontextrestored',
    () => {
      isLost = false;
    },
    options,
  );
  return {
    isLost: () => isLost,
    stop: () => {
      watch.abort();
    },
  };
};

/**
 * Tells the app that a room is open once the viewer has drawn it. The plugin says so as soon as the
 * picture is loaded; a slow phone needs much longer to draw it, and the app's loader hides the wait.
 */
const announcerFor = (
  viewer: Viewer,
  rooms: Rooms,
  { onSceneChanged }: Pick<TourViewerEvents, 'onSceneChanged'>,
) => {
  let isWaiting = false;
  const drawing = watchDrawing(viewer.container, () => {
    isWaiting = false;
  });
  viewer.addEventListener('render', () => {
    if (!isWaiting || rooms.pendingId !== null) return;
    isWaiting = false;
    onSceneChanged(rooms.currentId);
  });
  return {
    announceWhenDrawn: () => {
      if (drawing.isLost()) return;
      isWaiting = true;
      // The viewer draws only when something changed, and the room may be on screen already.
      viewer.needsUpdate();
    },
    /** After a failure the app shows its message; a late room would take it away. */
    cancel: () => {
      isWaiting = false;
    },
    stop: drawing.stop,
  };
};

/** Tells the app of each room reached and each info point tapped in it. */
const reportRooms = (
  viewer: Viewer,
  rooms: Rooms,
  announceWhenDrawn: () => void,
  { onHotspotTapped }: Pick<TourViewerEvents, 'onHotspotTapped'>,
) => {
  viewer
    .getPlugin<VirtualTourPlugin>(VirtualTourPlugin)
    .addEventListener('node-changed', ({ node }) => {
      rooms.currentId = node.id;
      rooms.pendingId = null;
      announceWhenDrawn();
    });
  viewer.getPlugin<MarkersPlugin>(MarkersPlugin).addEventListener('select-marker', ({ marker }) => {
    onHotspotTapped(rooms.currentId, marker.id);
  });
};

/** Takes the visitor to a room the app asked for. The app always hears where they ended up. */
const roomChanger = (
  viewer: Viewer,
  rooms: Rooms,
  announceWhenDrawn: () => void,
  onFailure: (error: unknown) => void,
) => {
  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
  return (sceneId: string) => {
    // The types leave out that there is no node while new nodes load.
    const open = tour.getCurrentNode() as VirtualTourNode | null;
    const isOpen = open?.id === sceneId;
    if (isOpen && rooms.pendingId === null) {
      announceWhenDrawn();
      return;
    }
    rooms.setOff(sceneId);
    // Back to the open room while another one loads: the plugin ignores its current room and would
    // go on to the other one, so this room is loaded again, looking the same way.
    const options = isOpen ? { forceUpdate: true, rotateTo: viewer.getPosition() } : undefined;
    tour.setCurrentNode(sceneId, options).catch(onFailure);
  };
};

const doorZoomFor = (viewer: Viewer) => {
  const doorZoom = createDoorZoom(viewer);
  viewer.addEventListener('panorama-loaded', doorZoom.onPictureArrived);
  return doorZoom;
};

/** Keeps rooms loading through a cancelled request; what it returns gives up the one on its way. */
const steadyLoading = (viewer: Viewer, tour: VirtualTourPlugin) => {
  const stopLoading = keepNewestLoad(viewer);
  return () => {
    stopLoading();
    forgetRoomOnItsWay(tour);
  };
};

/** Shows a tour in `container`. Errors go to `onError`; nothing is thrown after this returns. */
export const mountTourViewer = (
  container: HTMLElement,
  setup: TourViewerSetup,
  events: TourViewerEvents,
): TourViewer => {
  prepare(container, setup.options);
  let isLowMemory = setup.options.lowMemory;
  const startId = setup.sceneId ?? setup.tour.startSceneId;
  const rooms = createRooms(startId, events);
  const viewer = createViewer(container, setup, {
    onRoomChange: (sceneId, isZooming) => {
      rooms.pendingId = sceneId;
      doorZoom.prepare(isZooming);
    },
    isLowMemory: () => isLowMemory,
  });
  const doorZoom = doorZoomFor(viewer);
  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
  const stopLoading = steadyLoading(viewer, tour);
  const { announceWhenDrawn, cancel, stop } = announcerFor(viewer, rooms, events);
  const onFailure = (error: unknown) => {
    if (isAbortError(error)) return;
    cancel();
    // The room asked for did not open, so the visitor is still where they were.
    rooms.pendingId = null;
    if (!isFirstReport(error)) return;
    events.onError('panorama', describeError(error));
  };
  onDoorTap(viewer, rooms.setOff);
  reportRooms(viewer, rooms, announceWhenDrawn, events);
  viewer.addEventListener('panorama-error', ({ error }) => {
    onFailure(error);
  });
  return {
    setGyroscope: gyroscopeFor(viewer, () => rooms.pendingId !== null, events),
    goToScene: roomChanger(viewer, rooms, announceWhenDrawn, onFailure),
    switchToLowMemory: () => {
      if (isLowMemory) return;
      isLowMemory = true;
      doorZoom.prepare(false);
      // Mid-change, the room on its way is the one to open, not the one being left.
      rooms.pendingId ??= rooms.currentId;
      tour.setNodes(toNodes(setup.tour, true, hotspotElement, setup.files), rooms.pendingId);
    },
    destroy: () => {
      doorZoom.stop();
      stop();
      stopLoading();
      viewer.destroy();
    },
  };
};
