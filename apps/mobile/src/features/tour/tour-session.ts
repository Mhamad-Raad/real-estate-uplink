import {
  type GyroscopeState,
  parseTourEvent,
  type Tour,
  type TourCommand,
  type TourErrorCode,
  type ViewerLocale,
  type ViewerOptions,
} from '@uplink/contracts';

/** How often the page may be started again within `RESTART_WINDOW_MS` before the tour gives up. */
export const MAX_RESTARTS = 2;
/**
 * Deaths further apart than this are separate troubles (iOS ends background web pages now and then),
 * so they never add up to giving up. A room arriving does not count as healthy: the base image shows
 * before the tiles that may be what kills the page.
 */
export const RESTART_WINDOW_MS = 2 * 60 * 1000;

/** What the app remembers about a tour across restarts of its page. */
export type TourSession = {
  /** The room on screen, opened again after a restart. */
  readonly sceneId: string | undefined;
  /** Small tiles only, after a memory warning or a restart. Stays on. */
  readonly isLowMemory: boolean;
  /** When the page died, in milliseconds, within the last `RESTART_WINDOW_MS`. */
  readonly restartTimes: readonly number[];
};

export const NEW_SESSION: TourSession = {
  sceneId: undefined,
  isLowMemory: false,
  restartTimes: [],
};

/** Why the page had to be started again. */
export type RestartReason = 'processGone' | 'contextLost';

export type ViewerReaction =
  | { readonly kind: 'load' }
  | { readonly kind: 'sceneChanging'; readonly sceneId: string }
  | { readonly kind: 'sceneChanged'; readonly sceneId: string }
  | { readonly kind: 'hotspotTapped'; readonly hotspotId: string }
  | { readonly kind: 'gyroscope'; readonly state: GyroscopeState }
  | { readonly kind: 'restart'; readonly reason: RestartReason }
  | { readonly kind: 'error'; readonly code: TourErrorCode; readonly detail: string };

/** What the app does about one message from the page. Anything unreadable is an error. */
export const reactionTo = (raw: string): ViewerReaction => {
  const result = parseTourEvent(raw);
  if (!result.ok) return { kind: 'error', code: 'message', detail: result.reason };
  const event = result.message;
  switch (event.type) {
    case 'ready':
      return { kind: 'load' };
    case 'sceneChanging':
      return { kind: 'sceneChanging', sceneId: event.sceneId };
    case 'sceneChanged':
      return { kind: 'sceneChanged', sceneId: event.sceneId };
    case 'hotspotTapped':
      return { kind: 'hotspotTapped', hotspotId: event.hotspotId };
    case 'gyroscope':
      return { kind: 'gyroscope', state: event.state };
    case 'error':
      return event.code === 'contextLost'
        ? { kind: 'restart', reason: 'contextLost' }
        : { kind: 'error', code: event.code, detail: event.detail ?? '' };
  }
};

/** The tour for the page, opened where the visitor was if that room is still in it. */
export const loadCommand = (
  tour: Tour,
  locale: ViewerLocale,
  { reduceMotion }: Pick<ViewerOptions, 'reduceMotion'>,
  session: TourSession,
): TourCommand => {
  const sceneId = tour.scenes.some(({ id }) => id === session.sceneId)
    ? session.sceneId
    : undefined;
  return {
    type: 'load',
    tour,
    ...(sceneId === undefined ? {} : { sceneId }),
    locale,
    options: { reduceMotion, lowMemory: session.isLowMemory },
  };
};

/** After the page died, most often for memory: start it again with small tiles, or give up. */
export const afterRestart = (
  session: TourSession,
  now: number,
): { readonly session: TourSession; readonly hasStopped: boolean } => {
  const restartTimes = [
    ...session.restartTimes.filter((time) => now - time < RESTART_WINDOW_MS),
    now,
  ];
  return {
    session: { ...session, isLowMemory: true, restartTimes },
    hasStopped: restartTimes.length > MAX_RESTARTS,
  };
};

/** What the page has been given: a change to any of these is loaded into it again. */
export type LoadInput = {
  readonly tour: Tour;
  readonly locale: ViewerLocale;
  readonly reduceMotion: boolean;
};

export const isSameLoad = (a: LoadInput, b: LoadInput) =>
  a.tour === b.tour && a.locale === b.locale && a.reduceMotion === b.reduceMotion;

/**
 * A team page loads plain http from this computer. A build without the kit (a store build) must
 * never show it, so the page refuses to start instead.
 */
export const isPageAllowed = ({
  pageAllowsLocalMedia,
  isTeamBuild,
}: {
  readonly pageAllowsLocalMedia: boolean;
  readonly isTeamBuild: boolean;
}) => isTeamBuild || !pageAllowsLocalMedia;
