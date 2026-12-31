import {
  type Locale,
  type StaffTourScene,
  TOUR_LIMITS,
  type TourWrite,
  type ViewDirection,
  tourWriteSchema,
} from '@uplink/contracts';
import type { EditorItem } from '@uplink/tour-viewer';
import { withText } from '@/lib/i18n-text';
import { moveItem } from '@/lib/move-item';

export type DraftAction =
  | { readonly type: 'reset'; readonly tour: TourWrite }
  /** A save came back: take what was stored, unless the draft changed while it ran. */
  | { readonly type: 'saved'; readonly sent: TourWrite; readonly stored: TourWrite }
  | {
      readonly type: 'rename';
      readonly sceneId: string;
      readonly locale: Locale;
      readonly text: string;
    }
  | { readonly type: 'setFloor'; readonly sceneId: string; readonly floor: number }
  | { readonly type: 'move'; readonly from: number; readonly to: number }
  | { readonly type: 'setStart'; readonly sceneId: string }
  | { readonly type: 'setStartView'; readonly sceneId: string; readonly view: ViewDirection }
  | {
      readonly type: 'putLink';
      readonly sceneId: string;
      readonly to: string;
      /** The door to move there; a place past the last one adds a door. */
      readonly index: number;
      readonly at: ViewDirection;
    }
  | { readonly type: 'removeLink'; readonly sceneId: string; readonly index: number }
  | {
      readonly type: 'addHotspot';
      readonly sceneId: string;
      readonly at: ViewDirection;
    }
  | {
      readonly type: 'renameHotspot';
      readonly sceneId: string;
      readonly hotspotId: string;
      readonly locale: Locale;
      readonly text: string;
    }
  | { readonly type: 'removeHotspot'; readonly sceneId: string; readonly hotspotId: string };

const updateScene = (
  tour: TourWrite,
  sceneId: string,
  change: (scene: StaffTourScene) => StaffTourScene,
): TourWrite => ({
  ...tour,
  scenes: tour.scenes.map((scene) => (scene.id === sceneId ? change(scene) : scene)),
});

/** The first free id like `info-3` in a room. */
export const nextHotspotId = (scene: StaffTourScene) => {
  const used = new Set(scene.hotspots.map(({ id }) => id));
  let number = scene.hotspots.length + 1;
  while (used.has(`info-${String(number)}`)) number += 1;
  return `info-${String(number)}`;
};

/** Moves the door at `index`, or adds one at the end. No door leads from a room to itself. */
const putLink = (
  scene: StaffTourScene,
  { to, index, at }: Extract<DraftAction, { type: 'putLink' }>,
): StaffTourScene => {
  if (to === scene.id) return scene;
  const link = { to, yaw: at.yaw, pitch: at.pitch };
  if (index < scene.links.length) {
    return { ...scene, links: scene.links.map((old, place) => (place === index ? link : old)) };
  }
  if (scene.links.length >= TOUR_LIMITS.linksPerScene) return scene;
  return { ...scene, links: [...scene.links, link] };
};

/**
 * Where a door to `to` goes: over the one there is, so staff never make two to one room. A folder may
 * bring two; then the chosen one moves, or the first.
 */
const linkPlace = ({ links }: StaffTourScene, to: string, chosen: EditorItem | undefined) => {
  if (chosen?.kind === 'link' && links[chosen.index]?.to === to) return chosen.index;
  const first = links.findIndex((link) => link.to === to);
  return first === -1 ? links.length : first;
};

/** A new info point starts without a title; the editor asks for one before the tour can be saved. */
const addHotspot = (scene: StaffTourScene, at: ViewDirection): StaffTourScene =>
  scene.hotspots.length >= TOUR_LIMITS.hotspotsPerScene
    ? scene
    : {
        ...scene,
        hotspots: [
          ...scene.hotspots,
          { id: nextHotspotId(scene), yaw: at.yaw, pitch: at.pitch, title: { ckb: '' } },
        ],
      };

/** Every change the editor makes to a tour, as a pure function so it can be tested alone. */
export const draftReducer = (tour: TourWrite, action: DraftAction): TourWrite => {
  switch (action.type) {
    case 'reset':
      return action.tour;
    case 'saved':
      return isSameTour(tour, action.sent) ? action.stored : tour;
    case 'rename':
      return updateScene(tour, action.sceneId, (scene) => ({
        ...scene,
        name: withText(scene.name, action.locale, action.text),
      }));
    case 'setFloor':
      return updateScene(tour, action.sceneId, (scene) => ({ ...scene, floor: action.floor }));
    case 'move':
      return { ...tour, scenes: moveItem(tour.scenes, action.from, action.to) };
    case 'setStart':
      return tour.scenes.some(({ id }) => id === action.sceneId)
        ? { ...tour, startSceneId: action.sceneId }
        : tour;
    case 'setStartView':
      return updateScene(tour, action.sceneId, (scene) => ({ ...scene, initialView: action.view }));
    case 'putLink':
      return updateScene(tour, action.sceneId, (scene) => putLink(scene, action));
    case 'removeLink':
      return updateScene(tour, action.sceneId, (scene) => ({
        ...scene,
        links: scene.links.filter((_, index) => index !== action.index),
      }));
    case 'addHotspot':
      return updateScene(tour, action.sceneId, (scene) => addHotspot(scene, action.at));
    case 'renameHotspot':
      return updateScene(tour, action.sceneId, (scene) => ({
        ...scene,
        hotspots: scene.hotspots.map((hotspot) =>
          hotspot.id === action.hotspotId
            ? { ...hotspot, title: withText(hotspot.title, action.locale, action.text) }
            : hotspot,
        ),
      }));
    case 'removeHotspot':
      return updateScene(tour, action.sceneId, (scene) => ({
        ...scene,
        hotspots: scene.hotspots.filter(({ id }) => id !== action.hotspotId),
      }));
  }
};

export type DraftProblem =
  | { readonly kind: 'missingName'; readonly sceneId: string }
  | { readonly kind: 'missingInfoTitle'; readonly sceneId: string }
  | { readonly kind: 'unreachable'; readonly sceneId: string }
  | { readonly kind: 'invalid' };

const reachable = (tour: TourWrite) => {
  const byId = new Map(tour.scenes.map((scene) => [scene.id, scene]));
  const seen = new Set<string>();
  const queue = [tour.startSceneId];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(byId.get(id)?.links.map(({ to }) => to) ?? []));
  }
  return seen;
};

/**
 * What stops a save, in words staff can act on. The contract has the last word: anything it
 * refuses that is not named here is reported as `invalid`.
 */
export const draftProblems = (tour: TourWrite): DraftProblem[] => {
  const reached = reachable(tour);
  const named: DraftProblem[] = tour.scenes.flatMap((scene): DraftProblem[] => [
    ...(scene.name.ckb.trim() === '' ? [{ kind: 'missingName', sceneId: scene.id } as const] : []),
    ...(scene.hotspots.some(({ title }) => title.ckb.trim() === '')
      ? [{ kind: 'missingInfoTitle', sceneId: scene.id } as const]
      : []),
    ...(reached.has(scene.id) ? [] : [{ kind: 'unreachable', sceneId: scene.id } as const]),
  ]);
  if (named.length > 0) return named;
  return tourWriteSchema.safeParse(tour).success ? [] : [{ kind: 'invalid' }];
};

/** The rooms no door leads to from the start room, as a folder may bring them. */
export const cutOffRooms = (problems: readonly DraftProblem[]): ReadonlySet<string> =>
  new Set(problems.flatMap((problem) => (problem.kind === 'unreachable' ? [problem.sceneId] : [])));

/** The parts of a saved tour that staff write, for comparing with the draft. */
export const writableParts = ({ startSceneId, scenes }: TourWrite): TourWrite => ({
  startSceneId,
  scenes,
});

/** Deep equality for plain data. Key order does not count: the cache and the server differ in it. */
const isSameData = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => isSameData(item, b[index]))
    );
  }
  const left = Object.entries(a).filter(([, value]) => value !== undefined);
  const right = new Map(Object.entries(b).filter(([, value]) => value !== undefined));
  return (
    left.length === right.size && left.every(([key, value]) => isSameData(value, right.get(key)))
  );
};

export const isSameTour = (a: TourWrite, b: TourWrite) =>
  isSameData(writableParts(a), writableParts(b));

/**
 * What a click does in a placing mode: the change to make and the item to select after it. A
 * door to a room already linked moves, and is then the last in the list.
 */
export const placement = (
  mode: 'none' | 'door' | 'info',
  scene: StaffTourScene,
  doorTarget: string | undefined,
  at: ViewDirection,
  selected?: EditorItem,
): { readonly action: DraftAction; readonly item: EditorItem } | undefined => {
  switch (mode) {
    case 'none':
      return undefined;
    case 'door': {
      if (doorTarget === undefined || doorTarget === scene.id) return undefined;
      const index = linkPlace(scene, doorTarget, selected);
      return index >= TOUR_LIMITS.linksPerScene
        ? undefined
        : {
            action: { type: 'putLink', sceneId: scene.id, to: doorTarget, index, at },
            item: { kind: 'link', index },
          };
    }
    case 'info':
      return scene.hotspots.length >= TOUR_LIMITS.hotspotsPerScene
        ? undefined
        : {
            action: { type: 'addHotspot', sceneId: scene.id, at },
            item: { kind: 'hotspot', id: nextHotspotId(scene) },
          };
  }
};
