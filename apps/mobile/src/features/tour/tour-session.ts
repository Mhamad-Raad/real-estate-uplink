import {
  parseTourEvent,
  type Tour,
  type TourCommand,
  type TourErrorCode,
  type ViewerLocale,
  type ViewerOptions,
} from '@uplink/contracts';

/** How often the page may be started again after it died before the tour gives up. */
export const MAX_RESTARTS = 2;

/** What the app remembers about a tour across restarts of its page. */
export type TourSession = {
  /** The room on screen, opened again after a restart. */
  readonly sceneId: string | undefined;
  /** Small tiles only, after a memory warning or a restart. Stays on. */
  readonly isLowMemory: boolean;
  readonly restarts: number;
};

export const NEW_SESSION: TourSession = { sceneId: undefined, isLowMemory: false, restarts: 0 };

/** Why the page had to be started again. */
export type RestartReason = 'processGone' | 'contextLost';

export type ViewerReaction =
  | { readonly kind: 'load' }
  | { readonly kind: 'sceneChanged'; readonly sceneId: string }
  | { readonly kind: 'hotspotTapped'; readonly hotspotId: string }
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
    case 'sceneChanged':
      return { kind: 'sceneChanged', sceneId: event.sceneId };
    case 'hotspotTapped':
      return { kind: 'hotspotTapped', hotspotId: event.hotspotId };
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

/**
 * A room arrived: the page works again, so the restart count starts over. Small tiles stay, and
 * only a page that dies again and again before it shows a room ends the tour.
 */
export const afterSceneChanged = (session: TourSession, sceneId: string): TourSession => ({
  ...session,
  sceneId,
  restarts: 0,
});

/** After the page died, most often for memory: start it again with small tiles, or give up. */
export const afterRestart = (
  session: TourSession,
): { readonly session: TourSession; readonly hasStopped: boolean } => ({
  session: { ...session, isLowMemory: true, restarts: session.restarts + 1 },
  hasStopped: session.restarts >= MAX_RESTARTS,
});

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
