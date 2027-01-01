import { describe, expect, it } from 'vitest';
import { sceneOf, tourOf } from '../../../../tests/support/tour-fixtures.ts';
import {
  editDraft,
  ensureVersion,
  filesInUse,
  hasUnpublishedChanges,
  hide,
  publish,
  type SceneEdit,
  tourSnapshot,
} from './tour.ts';

const NOW = new Date('2026-12-25T08:00:00.000Z');

const editOf = (number: number, changes: Partial<SceneEdit> = {}): SceneEdit => {
  const { id, name, floor, initialView, links, hotspots } = sceneOf(number);
  return { id, name, floor, initialView, links, hotspots, ...changes };
};

describe('editing a draft', () => {
  it('moves the version on and leaves what customers see', () => {
    const live = publish(tourOf(), true, NOW);
    const edit = { startSceneId: 'room-2', scenes: [editOf(1, { floor: 1 }), editOf(2)] };
    const edited = editDraft(live, edit);
    expect(edited).toMatchObject({ version: live.version + 1, startSceneId: 'room-2' });
    expect(edited.scenes[0]?.floor).toBe(1);
    expect(edited.published).toBe(live.published);
    expect(hasUnpublishedChanges(edited)).toBe(true);
  });

  it('keeps each room its images and where it came from', () => {
    const edited = editDraft(tourOf(), { startSceneId: 'room-1', scenes: [editOf(1), editOf(2)] });
    expect(edited.scenes).toEqual(tourOf().scenes);
  });

  it('knows a name staff wrote from one they only sent back', () => {
    const name = { ckb: 'ژووری نووستن' };
    const scenes = [editOf(1, { name }), editOf(2)];
    const once = editDraft(tourOf(), { startSceneId: 'room-1', scenes });
    expect(once.scenes.map(({ isNameByStaff }) => isNameByStaff)).toEqual([true, false]);
    const again = editDraft(once, { startSceneId: 'room-1', scenes });
    expect(again.scenes[0]?.isNameByStaff).toBe(true);
  });

  it('may leave a room out, but not name one the tour does not have', () => {
    const without = editDraft(tourOf(), { startSceneId: 'room-1', scenes: [editOf(1)] });
    expect(without.scenes.map(({ id }) => id)).toEqual(['room-1']);
    const unknown = { startSceneId: 'room-1', scenes: [editOf(1, { id: 'attic' })] };
    expect(() => editDraft(tourOf(), unknown)).toThrow(/room_unknown/);
  });

  it('needs the version it was read at', () => {
    expect(() => {
      ensureVersion(tourOf({ version: 3 }), 2);
    }).toThrow();
    expect(() => {
      ensureVersion(tourOf({ version: 3 }), 3);
    }).not.toThrow();
  });
});

describe('publishing a tour', () => {
  it('copies only what customers see', () => {
    const hotspot = {
      id: 'oven',
      yaw: 1,
      pitch: 0,
      title: { ckb: 'فڕن' },
      body: { ckb: 'تێبینی' },
    };
    const tour = tourOf({ scenes: [sceneOf(1, { floor: 2, hotspots: [hotspot] }), sceneOf(2)] });
    const { published, publishedAt, version } = publish(tour, true, NOW);
    expect({ publishedAt, version }).toEqual({ publishedAt: NOW, version: 2 });
    const [scene] = published?.tour.scenes ?? [];
    expect(Object.keys(scene ?? {}).sort()).toEqual(
      ['baseKey', 'hotspots', 'id', 'initialView', 'links', 'mediaId', 'name', 'tiles'].sort(),
    );
    expect(scene?.hotspots).toEqual([{ id: 'oven', yaw: 1, pitch: 0, title: { ckb: 'فڕن' } }]);
  });

  it('leaves nothing unpublished, and refuses a tour nobody can walk', () => {
    expect(hasUnpublishedChanges(publish(tourOf(), true, NOW))).toBe(false);
    expect(() => publish(tourOf(), false, NOW)).toThrow(/tour_not_walkable/);
  });

  it('is undone by hiding, which keeps the draft and when it was published', () => {
    const hidden = hide(publish(tourOf(), true, NOW));
    expect(hidden).toMatchObject({ published: null, publishedAt: NOW, version: 3 });
    expect(hidden.scenes).toEqual(tourOf().scenes);
    expect(hasUnpublishedChanges(hidden)).toBe(false);
  });
});

describe('the files a tour needs', () => {
  it('are those of the draft and of what customers see', () => {
    const live = publish(tourOf(), true, NOW);
    const moved = { ...live, scenes: [sceneOf(1, { mediaId: 'newer' })] };
    expect([...filesInUse(moved)].sort()).toEqual(['file-1', 'file-2', 'newer']);
    expect(filesInUse(null).size).toBe(0);
  });
});

describe('the audit entry of a tour', () => {
  it('has its size and state', () => {
    expect(tourSnapshot(publish(tourOf(), true, NOW))).toMatchObject({
      status: 'published',
      rooms: 2,
    });
  });
});
