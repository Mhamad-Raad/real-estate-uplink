import { Viewer } from '@photo-sphere-viewer/core';
import { EquirectangularTilesAdapter } from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import { type MarkerConfig, MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import type {
  Tour,
  TourErrorCode,
  TourScene,
  ViewDirection,
  ViewerOptions,
} from '@uplink/contracts';
import { applyBrandColors, PANORAMA_COLOR } from './colors.ts';
import { doorElement, doorSize, hotspotElement } from './elements.ts';
import { panoramaFor } from './nodes.ts';
import { keepNewestLoad } from './steady-loading.ts';
import { describeError, isAbortError, isFirstReport } from './viewer.ts';

const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;
const HOTSPOT_SIZE = { width: 48, height: 48 };

/** A door or an info point of the room shown: doors by their place in the room's list. */
export type EditorItem =
  | { readonly kind: 'link'; readonly index: number }
  | { readonly kind: 'hotspot'; readonly id: string };

export type TourEditorEvents = {
  /** A click on the panorama, away from any marker: where a new door or info point goes. */
  readonly onPick: (direction: ViewDirection) => void;
  readonly onItemSelected: (item: EditorItem) => void;
  /** The room's first image is on screen, so the view can be read and set. */
  readonly onSceneShown: (sceneId: string) => void;
  readonly onError: (code: TourErrorCode, detail: string) => void;
};

export type TourEditor = {
  /** Shows a room with its doors and info points. The panorama reloads only for another room. */
  readonly show: (tour: Tour, sceneId: string, selected?: EditorItem) => void;
  /** Where the editor looks now, as a start view. */
  readonly view: () => ViewDirection;
  readonly lookAt: (direction: ViewDirection) => void;
  readonly destroy: () => void;
};

/** Directions the contracts accept: yaw in one turn from 0, pitch between straight down and up. */
export const normalizeDirection = ({ yaw, pitch }: ViewDirection): ViewDirection => ({
  yaw: ((yaw % TWO_PI) + TWO_PI) % TWO_PI,
  pitch: Math.min(HALF_PI, Math.max(-HALF_PI, pitch)),
});

const markerId = (item: EditorItem) =>
  item.kind === 'link' ? `link:${String(item.index)}` : `hotspot:${item.id}`;

/** Reads a marker id back. Ids are made here, so anything else is not ours. */
export const itemOfMarker = (id: string): EditorItem | undefined => {
  const [kind, rest = ''] = id.split(/:(.*)/su);
  if (kind === 'link' && /^\d+$/.test(rest)) return { kind: 'link', index: Number(rest) };
  if (kind === 'hotspot' && rest !== '') return { kind: 'hotspot', id: rest };
  return undefined;
};

const isSame = (a: EditorItem | undefined, b: EditorItem) =>
  a !== undefined && markerId(a) === markerId(b);

/** The markers of one room: each door shows the name of the room it opens. */
export const editorMarkers = (
  tour: Tour,
  scene: TourScene,
  selected?: EditorItem,
): MarkerConfig[] => {
  const names = new Map(tour.scenes.map(({ id, name }) => [id, name]));
  const mark = (item: EditorItem, element: HTMLElement) => {
    element.classList.toggle('uplink-selected', isSame(selected, item));
    return element;
  };
  return [
    ...scene.links.map((link, index): MarkerConfig => {
      const item: EditorItem = { kind: 'link', index };
      return {
        id: markerId(item),
        position: { yaw: link.yaw, pitch: link.pitch },
        element: mark(item, doorElement(names.get(link.to) ?? '')),
        size: doorSize,
        anchor: 'center center',
      };
    }),
    ...scene.hotspots.map((hotspot): MarkerConfig => {
      const item: EditorItem = { kind: 'hotspot', id: hotspot.id };
      return {
        id: markerId(item),
        position: { yaw: hotspot.yaw, pitch: hotspot.pitch },
        element: mark(item, hotspotElement(hotspot)),
        size: HOTSPOT_SIZE,
        anchor: 'center center',
      };
    }),
  ];
};

const createViewer = (container: HTMLElement, options: ViewerOptions) =>
  new Viewer({
    container,
    adapter: EquirectangularTilesAdapter.withConfig({ baseBlur: true, showErrorTile: false }),
    navbar: false,
    loadingTxt: '',
    canvasBackground: PANORAMA_COLOR,
    defaultZoomLvl: 0,
    moveInertia: !options.reduceMotion,
    mousewheel: true,
    keyboard: 'fullscreen',
    plugins: [MarkersPlugin],
  });

const prepare = (container: HTMLElement, { reduceMotion }: ViewerOptions) => {
  container.dir = 'ltr';
  container.classList.toggle('uplink-reduce-motion', reduceMotion);
  applyBrandColors(container);
};

/** Clicks, marker presses and failures go to the events; returns the failure handler. */
const listen = (viewer: Viewer, markers: MarkersPlugin, events: TourEditorEvents) => {
  const onFailure = (error: unknown) => {
    if (isAbortError(error) || !isFirstReport(error)) return;
    events.onError('panorama', describeError(error));
  };
  viewer.addEventListener('click', ({ data }) => {
    if (data.rightclick) return;
    events.onPick(normalizeDirection({ yaw: data.yaw, pitch: data.pitch }));
  });
  markers.addEventListener('select-marker', ({ marker }) => {
    const item = itemOfMarker(marker.id);
    if (item) events.onItemSelected(item);
  });
  viewer.addEventListener('panorama-error', ({ error }) => {
    onFailure(error);
  });
  return onFailure;
};

/**
 * The editor mode of the viewer, for the dashboard: one room at a time, doors that do not walk,
 * and clicks that report where they landed. The app's page uses `mountTourViewer` instead.
 */
export const mountTourEditor = (
  container: HTMLElement,
  options: ViewerOptions,
  events: TourEditorEvents,
): TourEditor => {
  prepare(container, options);
  const viewer = createViewer(container, options);
  const stopLoading = keepNewestLoad(viewer);
  const markers = viewer.getPlugin<MarkersPlugin>(MarkersPlugin);
  let shownBaseUrl: string | undefined;
  // What was asked for last; a room that loads late gets the markers of the newest tour.
  let latest: { tour: Tour; scene: TourScene; selected: EditorItem | undefined } | undefined;
  const placeMarkers = () => {
    if (latest) markers.setMarkers(editorMarkers(latest.tour, latest.scene, latest.selected));
  };
  const onFailure = listen(viewer, markers, events);
  return {
    show: (tour, sceneId, selected) => {
      const scene = tour.scenes.find(({ id }) => id === sceneId);
      if (!scene) return;
      const isNewRoom = sceneId !== latest?.scene.id || scene.tiles.baseUrl !== shownBaseUrl;
      latest = { tour, scene, selected };
      if (!isNewRoom) {
        placeMarkers();
        return;
      }
      shownBaseUrl = scene.tiles.baseUrl;
      markers.clearMarkers();
      viewer
        .setPanorama(panoramaFor(scene.tiles, options.lowMemory), {
          position: scene.initialView,
          transition: !options.reduceMotion,
          showLoader: false,
        })
        .then((done) => {
          // A newer room asked for meanwhile wins.
          if (!done || latest?.scene.id !== sceneId) return;
          placeMarkers();
          events.onSceneShown(sceneId);
        })
        .catch(onFailure);
    },
    view: () => normalizeDirection(viewer.getPosition()),
    lookAt: (direction) => {
      viewer.rotate(direction);
    },
    destroy: () => {
      stopLoading();
      viewer.destroy();
    },
  };
};
