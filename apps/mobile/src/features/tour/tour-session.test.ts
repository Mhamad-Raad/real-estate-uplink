import {
  encodeTourMessage,
  parseTourCommand,
  viewerLocaleSchema,
  type Tour,
} from '@uplink/contracts';
import { LOCALES } from '@uplink/i18n';
import {
  afterRestart,
  isPageAllowed,
  isSameLoad,
  loadCommand,
  MAX_RESTARTS,
  NEW_SESSION,
  reactionTo,
  RESTART_WINDOW_MS,
  type TourSession,
} from './tour-session';

const tiles = {
  baseUrl: 'https://media.example.com/hall/base.jpg',
  tilesUrl: 'https://media.example.com/hall/tiles',
  levels: [{ width: 4096, cols: 8, rows: 4 }],
};
const room = (id: string, to: string) => ({
  id,
  name: id,
  initialView: { yaw: 0, pitch: 0 },
  tiles,
  links: [{ to, yaw: 1, pitch: 0 }],
  hotspots: [],
});
const tour: Tour = {
  startSceneId: 'hall',
  scenes: [room('hall', 'kitchen'), room('kitchen', 'hall')],
};
const options = { reduceMotion: true };

describe('reactionTo', () => {
  it('loads the tour when the page is ready', () => {
    expect(reactionTo(encodeTourMessage({ type: 'ready' }))).toEqual({ kind: 'load' });
  });

  it('passes on scene changes and info point taps', () => {
    const changed = encodeTourMessage({ type: 'sceneChanged', sceneId: 'kitchen' });
    expect(reactionTo(changed)).toEqual({ kind: 'sceneChanged', sceneId: 'kitchen' });
    const changing = encodeTourMessage({ type: 'sceneChanging', sceneId: 'kitchen' });
    expect(reactionTo(changing)).toEqual({ kind: 'sceneChanging', sceneId: 'kitchen' });
    const tapped = encodeTourMessage({
      type: 'hotspotTapped',
      sceneId: 'hall',
      hotspotId: 'heater',
    });
    expect(reactionTo(tapped)).toEqual({ kind: 'hotspotTapped', hotspotId: 'heater' });
  });

  it('starts the page again when the GPU lost its drawing', () => {
    const lost = encodeTourMessage({ type: 'error', code: 'contextLost' });
    expect(reactionTo(lost)).toEqual({ kind: 'restart', reason: 'contextLost' });
  });

  it('passes on the page errors', () => {
    const failed = encodeTourMessage({ type: 'error', code: 'panorama', detail: 'Tile 0_0' });
    expect(reactionTo(failed)).toEqual({ kind: 'error', code: 'panorama', detail: 'Tile 0_0' });
    const noWebgl = encodeTourMessage({ type: 'error', code: 'noWebgl' });
    expect(reactionTo(noWebgl)).toEqual({ kind: 'error', code: 'noWebgl', detail: '' });
  });

  it.each(['not json', '{"type":"load"}', '{"type":"sceneChanged","sceneId":"<b>"}'])(
    'reports %j as a bad message',
    (raw) => {
      expect(reactionTo(raw)).toMatchObject({ kind: 'error', code: 'message' });
    },
  );
});

describe('loadCommand', () => {
  it('opens a new tour at its start, with the language and full tiles', () => {
    const load = loadCommand(tour, 'ckb', options, NEW_SESSION);
    expect(load).toEqual({
      type: 'load',
      tour,
      locale: 'ckb',
      options: { reduceMotion: true, lowMemory: false },
    });
    expect(parseTourCommand(encodeTourMessage(load)).ok).toBe(true);
  });

  it('opens the room the visitor was in, with small tiles, after the page died', () => {
    const { session } = afterRestart({ ...NEW_SESSION, sceneId: 'kitchen' }, 0);
    expect(loadCommand(tour, 'ar', options, session)).toMatchObject({
      sceneId: 'kitchen',
      options: { lowMemory: true },
    });
  });

  it('opens the start when the room is not in the new tour', () => {
    const load = loadCommand(tour, 'en', options, { ...NEW_SESSION, sceneId: 'attic' });
    expect(load).not.toHaveProperty('sceneId');
    expect(parseTourCommand(encodeTourMessage(load)).ok).toBe(true);
  });
});

describe('afterRestart', () => {
  const SECOND = 1000;
  const HOUR = 60 * 60 * SECOND;

  /** Deaths at these times, each followed by the room arriving again. */
  const stoppedAfter = (times: readonly number[]) => {
    let session: TourSession = { ...NEW_SESSION, sceneId: 'kitchen' };
    return times.map((now) => {
      const next = afterRestart(session, now);
      session = { ...next.session, sceneId: 'kitchen' };
      return next.hasStopped;
    });
  };

  it('gives up when the page dies again soon after each room arrives', () => {
    expect(stoppedAfter([0, 20 * SECOND, 40 * SECOND])).toEqual([false, false, true]);
  });

  it(`gives up at ${String(MAX_RESTARTS + 1)} deaths within the window, wherever they fall`, () => {
    const justInside = RESTART_WINDOW_MS - SECOND;
    expect(stoppedAfter([0, 10 * SECOND, justInside])).toEqual([false, false, true]);
  });

  it('never gives up for healthy recoveries hours apart', () => {
    const times = Array.from({ length: 10 }, (_, i) => i * HOUR);
    expect(stoppedAfter(times)).toEqual(times.map(() => false));
  });

  it('forgets deaths older than the window and keeps small tiles', () => {
    const next = afterRestart(
      { ...NEW_SESSION, restartTimes: [0, 10 * SECOND] },
      RESTART_WINDOW_MS + 10 * SECOND,
    );
    expect(next).toEqual({
      hasStopped: false,
      session: {
        ...NEW_SESSION,
        isLowMemory: true,
        restartTimes: [RESTART_WINDOW_MS + 10 * SECOND],
      },
    });
  });
});

describe('the viewer languages', () => {
  it('are the app languages', () => {
    expect(viewerLocaleSchema.options).toEqual([...LOCALES]);
  });
});

describe('isSameLoad', () => {
  const load = { tour, locale: 'ckb', reduceMotion: false } as const;

  it('is the same for the same tour object, language and setting', () => {
    expect(isSameLoad(load, { ...load })).toBe(true);
  });

  it.each([{ tour: { ...tour } }, { locale: 'ar' as const }, { reduceMotion: true }])(
    'changes with %o',
    (change) => {
      expect(isSameLoad(load, { ...load, ...change })).toBe(false);
    },
  );
});

describe('isPageAllowed', () => {
  it.each([
    { pageAllowsLocalMedia: false, isTeamBuild: false, allowed: true },
    { pageAllowsLocalMedia: false, isTeamBuild: true, allowed: true },
    { pageAllowsLocalMedia: true, isTeamBuild: true, allowed: true },
    { pageAllowsLocalMedia: true, isTeamBuild: false, allowed: false },
  ])(
    'local media $pageAllowsLocalMedia in team build $isTeamBuild: $allowed',
    ({ allowed, ...build }) => {
      expect(isPageAllowed(build)).toBe(allowed);
    },
  );
});
