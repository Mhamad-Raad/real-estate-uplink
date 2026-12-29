import type { Tour } from '@uplink/contracts';
import {
  hotspotTitle,
  INITIAL_TOUR_STATE,
  phaseFor,
  tourReducer,
  type TourAction,
} from './tour-state';

const run = (...actions: TourAction[]) => actions.reduce(tourReducer, INITIAL_TOUR_STATE);

const tiles = {
  baseUrl: 'https://media.example.com/a/base.jpg',
  tilesUrl: 'https://media.example.com/a/tiles',
  levels: [{ width: 2048, cols: 4, rows: 2 }],
};
const tour: Tour = {
  startSceneId: 'hall',
  scenes: [
    {
      id: 'hall',
      name: 'Hall',
      initialView: { yaw: 0, pitch: 0 },
      tiles,
      links: [{ to: 'kitchen', yaw: 1, pitch: 0 }],
      hotspots: [],
    },
    {
      id: 'kitchen',
      name: 'Kitchen',
      initialView: { yaw: 0, pitch: 0 },
      tiles,
      links: [{ to: 'hall', yaw: 1, pitch: 0 }],
      hotspots: [{ id: 'oven', yaw: 2, pitch: 0, title: 'New oven' }],
    },
  ],
};

describe('tourReducer', () => {
  it('shows a room once it arrives, and drops the last room’s info card', () => {
    const state = run(
      { type: 'sceneChanged', sceneId: 'kitchen' },
      { type: 'hotspotTapped', hotspotId: 'oven' },
      { type: 'sceneChanged', sceneId: 'hall' },
    );
    expect(state).toMatchObject({ phase: 'showing', sceneId: 'hall', hotspotId: null });
  });

  it('goes back to opening after a restart, no longer following the phone', () => {
    const state = run(
      { type: 'sceneChanged', sceneId: 'hall' },
      { type: 'gyroscope', state: 'on' },
      { type: 'restarted' },
    );
    expect(state).toMatchObject({ phase: 'opening', sceneId: null, gyroscope: 'off' });
  });

  it('starts afresh on retry', () => {
    const state = run({ type: 'problem', problem: 'stopped' }, { type: 'retry' });
    expect(state).toEqual(INITIAL_TOUR_STATE);
  });

  it('waits for a room the page is going to, and leaves an open panel alone', () => {
    const state = run(
      { type: 'sceneChanged', sceneId: 'hall' },
      { type: 'openPanel', panel: 'rooms' },
      { type: 'sceneChanging', sceneId: 'kitchen' },
    );
    expect(state).toMatchObject({ sceneId: 'hall', pendingSceneId: 'kitchen', panel: 'rooms' });
  });

  it('remembers a picked room until something arrives, fails or starts again', () => {
    const picked = [
      { type: 'sceneChanged', sceneId: 'hall' },
      { type: 'openPanel', panel: 'rooms' },
      { type: 'roomPicked', sceneId: 'kitchen' },
    ] as const satisfies TourAction[];
    expect(run(...picked)).toMatchObject({
      phase: 'showing',
      sceneId: 'hall',
      pendingSceneId: 'kitchen',
      panel: null,
    });
    const endings = [
      { type: 'sceneChanged', sceneId: 'kitchen' },
      { type: 'problem', problem: 'panorama' },
      { type: 'restarted' },
    ] as const satisfies TourAction[];
    for (const ending of endings) expect(run(...picked, ending).pendingSceneId).toBeNull();
  });

  it('closes panels and cards on a problem', () => {
    const state = run(
      { type: 'openPanel', panel: 'rooms' },
      { type: 'problem', problem: 'noWebgl' },
    );
    expect(state).toMatchObject({ phase: 'unsupported', panel: null });
  });

  it('keeps one panel or card at a time', () => {
    expect(
      run({ type: 'openPanel', panel: 'info' }, { type: 'hotspotTapped', hotspotId: 'oven' }),
    ).toMatchObject({
      panel: null,
      hotspotId: 'oven',
    });
    expect(
      run({ type: 'hotspotTapped', hotspotId: 'oven' }, { type: 'openPanel', panel: 'rooms' }),
    ).toMatchObject({
      panel: 'rooms',
      hotspotId: null,
    });
  });

  it('waits for the page before the gyroscope counts as on', () => {
    expect(run({ type: 'gyroscopeAsked', isOn: true }).gyroscope).toBe('starting');
    expect(
      run({ type: 'gyroscopeAsked', isOn: true }, { type: 'gyroscope', state: 'denied' }).gyroscope,
    ).toBe('off');
  });
});

describe('phaseFor', () => {
  it.each([
    ['noWebgl', 'unsupported'],
    ['unsafePage', 'unsupported'],
    ['stopped', 'failed'],
    ['panorama', 'failed'],
  ] as const)('%s → %s', (problem, phase) => {
    expect(phaseFor(problem)).toBe(phase);
  });
});

describe('hotspotTitle', () => {
  it('finds the title in the room on screen only', () => {
    expect(hotspotTitle(tour, 'kitchen', 'oven')).toBe('New oven');
    expect(hotspotTitle(tour, 'hall', 'oven')).toBeUndefined();
    expect(hotspotTitle(tour, 'kitchen', null)).toBeUndefined();
  });
});
