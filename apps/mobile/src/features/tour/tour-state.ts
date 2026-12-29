import type { GyroscopeState, Tour } from '@uplink/contracts';
import type { TourProblem } from './use-viewer-bridge';

/**
 * `opening`: the page is getting the room ready; `showing`: a room is on screen; `failed`: the
 * viewer gave up, trying again may help; `unsupported`: this phone or build cannot show the tour.
 */
export type TourPhase = 'opening' | 'showing' | 'failed' | 'unsupported';

export type TourPanel = 'rooms' | 'info';

/** Following the phone's movement: asked for and waiting for the page, or on. */
export type GyroscopeMode = 'off' | 'starting' | 'on';

export type TourState = {
  readonly phase: TourPhase;
  /** The room on screen. Null until the page has it, and again while a new page opens. */
  readonly sceneId: string | null;
  /** A room on its way, picked from the list or behind a tapped door. */
  readonly pendingSceneId: string | null;
  readonly panel: TourPanel | null;
  readonly hotspotId: string | null;
  readonly gyroscope: GyroscopeMode;
};

export const INITIAL_TOUR_STATE: TourState = {
  phase: 'opening',
  sceneId: null,
  pendingSceneId: null,
  panel: null,
  hotspotId: null,
  gyroscope: 'off',
};

export type TourAction =
  | { readonly type: 'sceneChanging'; readonly sceneId: string }
  | { readonly type: 'sceneChanged'; readonly sceneId: string }
  | { readonly type: 'roomPicked'; readonly sceneId: string }
  | { readonly type: 'problem'; readonly problem: TourProblem }
  | { readonly type: 'restarted' }
  | { readonly type: 'retry' }
  | { readonly type: 'openPanel'; readonly panel: TourPanel }
  | { readonly type: 'closePanel' }
  | { readonly type: 'hotspotTapped'; readonly hotspotId: string }
  | { readonly type: 'closeHotspot' }
  | { readonly type: 'gyroscopeAsked'; readonly isOn: boolean }
  | { readonly type: 'gyroscope'; readonly state: GyroscopeState };

/** Trying again cannot help when the phone has no WebGL 2 or the build has the wrong page. */
export const phaseFor = (problem: TourProblem): TourPhase => {
  switch (problem) {
    case 'noWebgl':
    case 'unsafePage':
      return 'unsupported';
    case 'stopped':
    case 'panorama':
    case 'viewer':
    case 'message':
    case 'contextLost':
      return 'failed';
  }
};

const gyroscopeModeFor = (state: GyroscopeState): GyroscopeMode => (state === 'on' ? 'on' : 'off');

export const tourReducer = (state: TourState, action: TourAction): TourState => {
  switch (action.type) {
    case 'sceneChanging':
      return { ...state, pendingSceneId: action.sceneId };
    case 'sceneChanged':
      // A room arrived, so an earlier problem is over, and an info card of the last room goes.
      return {
        ...state,
        phase: 'showing',
        sceneId: action.sceneId,
        pendingSceneId: null,
        hotspotId: null,
      };
    case 'roomPicked':
      return { ...state, pendingSceneId: action.sceneId, panel: null, hotspotId: null };
    case 'problem':
      return {
        ...state,
        phase: phaseFor(action.problem),
        pendingSceneId: null,
        panel: null,
        hotspotId: null,
      };
    case 'restarted':
      // A new page opens the same room; it does not follow the phone until asked again.
      return {
        ...state,
        phase: 'opening',
        sceneId: null,
        pendingSceneId: null,
        hotspotId: null,
        gyroscope: 'off',
      };
    case 'retry':
      return INITIAL_TOUR_STATE;
    case 'openPanel':
      return { ...state, panel: action.panel, hotspotId: null };
    case 'closePanel':
      return { ...state, panel: null };
    case 'hotspotTapped':
      return { ...state, hotspotId: action.hotspotId, panel: null };
    case 'closeHotspot':
      return { ...state, hotspotId: null };
    case 'gyroscopeAsked':
      return { ...state, gyroscope: action.isOn ? 'starting' : 'off' };
    case 'gyroscope':
      return { ...state, gyroscope: gyroscopeModeFor(action.state) };
  }
};

/** The room on screen, or the start room while the page opens. */
export const roomOf = (tour: Tour, sceneId: string | null) =>
  tour.scenes.find(({ id }) => id === (sceneId ?? tour.startSceneId));

/** The title of a tapped info point, looked up in the tour the app already has. */
export const hotspotTitle = (tour: Tour, sceneId: string | null, hotspotId: string | null) =>
  hotspotId === null
    ? undefined
    : roomOf(tour, sceneId)?.hotspots.find(({ id }) => id === hotspotId)?.title;
