import { Viewer } from '@photo-sphere-viewer/core';
import { EquirectangularTilesAdapter } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { VirtualTourPlugin } from '@photo-sphere-viewer/virtual-tour-plugin';
import type { Tour, TourErrorCode, ViewerOptions } from '@uplink/contracts';
import { PANORAMA_COLOR } from './colors.ts';
import { doorElement, doorSize, hotspotElement } from './elements.ts';
import { toNodes } from './nodes.ts';
import { transitionFor } from './transition.ts';

export type TourViewerEvents = {
  readonly onSceneChanged: (sceneId: string) => void;
  readonly onHotspotTapped: (sceneId: string, hotspotId: string) => void;
  readonly onError: (code: TourErrorCode, detail: string) => void;
};

export type TourViewerSetup = {
  readonly tour: Tour;
  readonly sceneId?: string | undefined;
  readonly options: ViewerOptions;
};

export type TourViewer = {
  readonly goToScene: (sceneId: string) => void;
  /** Reloads the room with smaller tiles. Stays on for the rest of the tour. */
  readonly switchToLowMemory: () => void;
  readonly destroy: () => void;
};

/** The viewer draws with WebGL 2 and shows its own error page without it, so check first. */
export const webglSupport = () => {
  const has = (kind: 'webgl' | 'webgl2') =>
    document.createElement('canvas').getContext(kind) !== null;
  return { webgl2: has('webgl2'), webgl1: has('webgl') };
};

/** A room change stopped by a newer one, as when a door is tapped during a change. Not a failure. */
export const isAbortError = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError';

export const describeError = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

const createViewer = (container: HTMLElement, { tour, sceneId, options }: TourViewerSetup) => {
  const names = new Map(tour.scenes.map(({ id, name }) => [id, name]));
  const nodes = toNodes(tour, options.lowMemory, hotspotElement);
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
      VirtualTourPlugin.withConfig({
        dataMode: 'client',
        positionMode: 'manual',
        renderMode: '2d',
        nodes,
        startNodeId: sceneId ?? tour.startSceneId,
        preload: true,
        showLinkTooltip: false,
        arrowStyle: {
          element: ({ nodeId }) => doorElement(names.get(nodeId) ?? ''),
          size: doorSize,
        },
        transitionOptions: transitionFor(tour, options),
      }),
    ],
  });
};

/** Shows a tour in `container`. Errors go to `onError`; nothing is thrown after this returns. */
export const mountTourViewer = (
  container: HTMLElement,
  setup: TourViewerSetup,
  events: TourViewerEvents,
): TourViewer => {
  // Doors are placed by position from the start edge, so the page stays left to right. Each
  // name picks its own direction.
  container.dir = 'ltr';
  container.classList.toggle('uplink-reduce-motion', setup.options.reduceMotion);
  const viewer = createViewer(container, setup);
  const tour = viewer.getPlugin<VirtualTourPlugin>(VirtualTourPlugin);
  const markers = viewer.getPlugin<MarkersPlugin>(MarkersPlugin);
  let isLowMemory = setup.options.lowMemory;
  // The plugin has no current room before the first one loads or after new nodes are set, so the
  // last room the viewer reached is kept here.
  let currentSceneId = setup.sceneId ?? setup.tour.startSceneId;
  // A failed room arrives both as a panorama error and as a rejected change; report it once.
  const reported = new WeakSet<object>();
  const onFailure = (error: unknown) => {
    if (isAbortError(error)) return;
    if (typeof error === 'object' && error !== null) {
      if (reported.has(error)) return;
      reported.add(error);
    }
    events.onError('panorama', describeError(error));
  };
  tour.addEventListener('node-changed', ({ node }) => {
    currentSceneId = node.id;
    events.onSceneChanged(node.id);
  });
  markers.addEventListener('select-marker', ({ marker }) => {
    events.onHotspotTapped(currentSceneId, marker.id);
  });
  viewer.addEventListener('panorama-error', ({ error }) => {
    onFailure(error);
  });
  return {
    goToScene: (sceneId) => {
      tour.setCurrentNode(sceneId).catch(onFailure);
    },
    switchToLowMemory: () => {
      if (isLowMemory) return;
      tour.setNodes(toNodes(setup.tour, true, hotspotElement), currentSceneId);
      isLowMemory = true;
    },
    destroy: () => {
      viewer.destroy();
    },
  };
};
