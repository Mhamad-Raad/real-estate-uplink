import {
  encodeTourMessage,
  parseTourCommand,
  viewerLocaleSchema,
  type Tour,
} from '@uplink/contracts';
import { LOCALES } from '@uplink/i18n';
import {
  afterRestart,
  afterSceneChanged,
  isPageAllowed,
  isSameLoad,
  loadCommand,
  MAX_RESTARTS,
  NEW_SESSION,
  reactionTo,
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
    const { session } = afterRestart({ ...NEW_SESSION, sceneId: 'kitchen' });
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
  it(`starts the page again ${String(MAX_RESTARTS)} times, then gives up`, () => {
    let session: TourSession = { ...NEW_SESSION, sceneId: 'kitchen' };
    const stopped: boolean[] = [];
    for (let i = 0; i <= MAX_RESTARTS; i++) {
      const next = afterRestart(session);
      session = { ...next.session };
      stopped.push(next.hasStopped);
    }
    expect(stopped).toEqual([false, false, true]);
    expect(session).toEqual({ sceneId: 'kitchen', isLowMemory: true, restarts: 3 });
  });
});

describe('the viewer languages', () => {
  it('are the app languages', () => {
    expect(viewerLocaleSchema.options).toEqual([...LOCALES]);
  });
});

describe('afterSceneChanged', () => {
  it('starts the restart count over once a room arrives, and keeps small tiles', () => {
    let session: TourSession = NEW_SESSION;
    for (let i = 0; i < MAX_RESTARTS * 3; i++) {
      const next = afterRestart(session);
      expect(next.hasStopped).toBe(false);
      session = afterSceneChanged(next.session, 'kitchen');
    }
    expect(session).toEqual({ sceneId: 'kitchen', isLowMemory: true, restarts: 0 });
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
