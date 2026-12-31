import { type StaffTourScene, TOUR_LIMITS, type TourWrite } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import {
  cutOffRooms,
  draftProblems,
  draftReducer,
  isSameTour,
  nextHotspotId,
  placement,
} from './tour-draft';

const scene = (id: string, links: string[]): StaffTourScene => ({
  id,
  name: { ckb: `ژووری ${id}`, en: `Room ${id}` },
  floor: 0,
  initialView: { yaw: 0, pitch: 0 },
  tiles: {
    baseUrl: `https://media.example.com/${id}/base.jpg`,
    tilesUrl: `https://media.example.com/${id}/tiles`,
    levels: [{ width: 4096, cols: 8, rows: 4 }],
  },
  links: links.map((to) => ({ to, yaw: 1, pitch: 0 })),
  hotspots: [],
});

const tour: TourWrite = {
  startSceneId: 'hall',
  scenes: [
    scene('hall', ['kitchen']),
    scene('kitchen', ['hall', 'bath']),
    scene('bath', ['kitchen']),
  ],
};
const at = { yaw: 2, pitch: -0.2 };
const find = (draft: TourWrite, id: string) => {
  const found = draft.scenes.find((item) => item.id === id);
  if (!found) throw new Error(`No ${id} in the draft.`);
  return found;
};

describe('draftReducer', () => {
  it('renames a room; an empty Arabic or English name means not written', () => {
    const named = draftReducer(tour, {
      type: 'rename',
      sceneId: 'hall',
      locale: 'ar',
      text: 'صالة',
    });
    expect(find(named, 'hall').name).toEqual({ ckb: 'ژووری hall', ar: 'صالة', en: 'Room hall' });
    const cleared = draftReducer(named, {
      type: 'rename',
      sceneId: 'hall',
      locale: 'en',
      text: ' ',
    });
    expect(find(cleared, 'hall').name).toEqual({ ckb: 'ژووری hall', ar: 'صالة' });
  });

  it('reorders rooms and sets the start room only to a room that exists', () => {
    const moved = draftReducer(tour, { type: 'move', from: 2, to: 0 });
    expect(moved.scenes.map(({ id }) => id)).toEqual(['bath', 'hall', 'kitchen']);
    expect(draftReducer(tour, { type: 'setStart', sceneId: 'bath' }).startSceneId).toBe('bath');
    expect(draftReducer(tour, { type: 'setStart', sceneId: 'attic' }).startSceneId).toBe('hall');
  });

  it('moves only the chosen door when a folder brought two to the same room', () => {
    const twice: TourWrite = {
      ...tour,
      scenes: tour.scenes.map((item) =>
        item.id === 'kitchen' ? scene('kitchen', ['hall', 'bath', 'hall']) : item,
      ),
    };
    const kitchen = find(twice, 'kitchen');
    const chosen = placement('door', kitchen, 'hall', at, { kind: 'link', index: 2 });
    if (chosen === undefined) throw new Error('Nothing placed');
    expect(chosen.item).toEqual({ kind: 'link', index: 2 });
    expect(find(draftReducer(twice, chosen.action), 'kitchen').links).toEqual([
      { to: 'hall', yaw: 1, pitch: 0 },
      { to: 'bath', yaw: 1, pitch: 0 },
      { to: 'hall', ...at },
    ]);
    // Another door is chosen, or none: the first one there moves.
    expect(placement('door', kitchen, 'hall', at, { kind: 'link', index: 1 })?.item).toEqual({
      kind: 'link',
      index: 0,
    });
  });

  it('keeps one door per room: placing it again moves it', () => {
    const added = draftReducer(tour, {
      type: 'putLink',
      sceneId: 'kitchen',
      to: 'hall',
      index: 0,
      at,
    });
    expect(find(added, 'kitchen').links).toEqual([
      { to: 'hall', ...at },
      { to: 'bath', yaw: 1, pitch: 0 },
    ]);
  });

  it('never adds a door from a room to itself', () => {
    const same = draftReducer(tour, { type: 'putLink', sceneId: 'hall', to: 'hall', index: 1, at });
    expect(find(same, 'hall').links).toHaveLength(1);
  });

  it('adds, names and removes info points', () => {
    const added = draftReducer(tour, { type: 'addHotspot', sceneId: 'hall', at });
    expect(find(added, 'hall').hotspots).toEqual([{ id: 'info-1', ...at, title: { ckb: '' } }]);
    const named = draftReducer(added, {
      type: 'renameHotspot',
      sceneId: 'hall',
      hotspotId: 'info-1',
      locale: 'ckb',
      text: 'سۆبە',
    });
    expect(find(named, 'hall').hotspots[0]?.title).toEqual({ ckb: 'سۆبە' });
    const removed = draftReducer(named, {
      type: 'removeHotspot',
      sceneId: 'hall',
      hotspotId: 'info-1',
    });
    expect(find(removed, 'hall').hotspots).toEqual([]);
  });

  it('removes a door and sets a start view', () => {
    const removed = draftReducer(tour, { type: 'removeLink', sceneId: 'kitchen', index: 0 });
    expect(find(removed, 'kitchen').links.map(({ to }) => to)).toEqual(['bath']);
    const viewed = draftReducer(tour, { type: 'setStartView', sceneId: 'bath', view: at });
    expect(find(viewed, 'bath').initialView).toEqual(at);
  });
});

describe('the floor of a room', () => {
  it('changes for that room only', () => {
    const raised = draftReducer(tour, { type: 'setFloor', sceneId: 'bath', floor: 1 });
    expect(raised.scenes.map(({ floor }) => floor)).toEqual([0, 0, 1]);
    expect(isSameTour(tour, raised)).toBe(false);
  });
});

describe('cutOffRooms', () => {
  it('holds the rooms no door leads to, and none once a door is placed', () => {
    const cut = draftReducer(tour, { type: 'removeLink', sceneId: 'kitchen', index: 1 });
    expect([...cutOffRooms(draftProblems(cut))]).toEqual(['bath']);
    const fixed = draftReducer(cut, { type: 'putLink', sceneId: 'hall', to: 'bath', index: 1, at });
    expect(cutOffRooms(draftProblems(fixed)).size).toBe(0);
  });
});

describe('nextHotspotId', () => {
  it('skips ids already used', () => {
    const used = {
      ...scene('hall', []),
      hotspots: [{ id: 'info-2', yaw: 0, pitch: 0, title: { ckb: 'x' } }],
    };
    expect(nextHotspotId(used)).toBe('info-3');
  });
});

describe('placement', () => {
  const kitchen = find(tour, 'kitchen');

  it('selects the door just placed', () => {
    expect(placement('door', kitchen, 'hall', at)?.item).toEqual({ kind: 'link', index: 0 });
  });

  it('places nothing without a mode, a target, or room left', () => {
    expect(placement('none', kitchen, 'hall', at)).toBeUndefined();
    expect(placement('door', kitchen, undefined, at)).toBeUndefined();
    expect(placement('door', kitchen, 'kitchen', at)).toBeUndefined();
    const full = {
      ...kitchen,
      hotspots: Array.from({ length: TOUR_LIMITS.hotspotsPerScene }, (_, i) => ({
        id: `info-${String(i + 1)}`,
        yaw: 0,
        pitch: 0,
        title: { ckb: 'x' },
      })),
    };
    expect(placement('info', full, undefined, at)).toBeUndefined();
  });
});

describe('draftProblems', () => {
  it('finds nothing in a tour that can be walked', () => {
    expect(draftProblems(tour)).toEqual([]);
  });

  it('names rooms that cannot be reached and missing Kurdish text', () => {
    const cut = draftReducer(tour, { type: 'removeLink', sceneId: 'kitchen', index: 1 });
    const unnamed = draftReducer(cut, { type: 'rename', sceneId: 'hall', locale: 'ckb', text: '' });
    const untitled = draftReducer(unnamed, { type: 'addHotspot', sceneId: 'kitchen', at });
    expect(draftProblems(untitled)).toEqual([
      { kind: 'missingName', sceneId: 'hall' },
      { kind: 'missingInfoTitle', sceneId: 'kitchen' },
      { kind: 'unreachable', sceneId: 'bath' },
    ]);
  });

  it('lets the contract refuse what is not named', () => {
    const long = draftReducer(tour, {
      type: 'rename',
      sceneId: 'hall',
      locale: 'ckb',
      text: 'x'.repeat(TOUR_LIMITS.nameLength + 1),
    });
    expect(draftProblems(long)).toEqual([{ kind: 'invalid' }]);
  });
});

describe('isSameTour', () => {
  it('sees a change in any room', () => {
    expect(isSameTour(tour, { ...tour })).toBe(true);
    expect(isSameTour(tour, draftReducer(tour, { type: 'move', from: 0, to: 1 }))).toBe(false);
    expect(
      isSameTour(
        tour,
        draftReducer(tour, { type: 'rename', sceneId: 'bath', locale: 'ar', text: 'حمام' }),
      ),
    ).toBe(false);
  });

  it('does not care about key order', () => {
    const reordered: TourWrite = {
      scenes: tour.scenes.map(({ links, hotspots, ...rest }) => ({
        hotspots,
        links: links.map(({ to, yaw, pitch }) => ({ pitch, yaw, to })),
        ...rest,
      })),
      startSceneId: tour.startSceneId,
    };
    expect(isSameTour(tour, reordered)).toBe(true);
  });
});
