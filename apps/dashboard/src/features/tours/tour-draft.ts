import {
  type Locale,
  type StaffTourScene,
  TOUR_LIMITS,
  type TourWrite,
  type ViewDirection,
  tourWriteSchema,
} from '@uplink/contracts';
import type { EditorItem } from '@uplink/tour-viewer';

/** Text in three languages; an empty Arabic or English field means "not written yet". */
type Texts = StaffTourScene['name'];

export type DraftAction =
  | { readonly type: 'reset'; readonly tour: TourWrite }
  | {
      readonly type: 'rename';
      readonly sceneId: string;
      readonly locale: Locale;
      readonly text: string;
    }
  | { readonly type: 'move'; readonly from: number; readonly to: number }
  | { readonly type: 'setStart'; readonly sceneId: string }
  | { readonly type: 'setStartView'; readonly sceneId: string; readonly view: ViewDirection }
  | {
      readonly type: 'addLink';
      readonly sceneId: string;
      readonly to: string;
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

const written = (text: string | undefined) =>
  text !== undefined && text.trim() !== '' ? text : undefined;

const withText = (texts: Texts, locale: Locale, text: string): Texts => {
  const ar = written(locale === 'ar' ? text : texts.ar);
  const en = written(locale === 'en' ? text : texts.en);
  return {
    ckb: locale === 'ckb' ? text : texts.ckb,
    ...(ar !== undefined && { ar }),
    ...(en !== undefined && { en }),
  };
};

const updateScene = (
  tour: TourWrite,
  sceneId: string,
  change: (scene: StaffTourScene) => StaffTourScene,
): TourWrite => ({
  ...tour,
  scenes: tour.scenes.map((scene) => (scene.id === sceneId ? change(scene) : scene)),
});

/** Moves one item from one place in the list to another; out-of-range moves change nothing. */
export const moveItem = <Item>(items: readonly Item[], from: number, to: number): Item[] => {
  const moved = items[from];
  if (moved === undefined || to < 0 || to >= items.length || from === to) return [...items];
  const rest = items.filter((_, index) => index !== from);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
};

/** The first free id like `info-3` in a room. */
export const nextHotspotId = (scene: StaffTourScene) => {
  const used = new Set(scene.hotspots.map(({ id }) => id));
  let number = scene.hotspots.length + 1;
  while (used.has(`info-${String(number)}`)) number += 1;
  return `info-${String(number)}`;
};

/** A room has one door to each other room: placing it again moves it. */
const addLink = (scene: StaffTourScene, to: string, at: ViewDirection): StaffTourScene => {
  if (to === scene.id) return scene;
  const others = scene.links.filter((link) => link.to !== to);
  if (others.length >= TOUR_LIMITS.linksPerScene) return scene;
  return { ...scene, links: [...others, { to, yaw: at.yaw, pitch: at.pitch }] };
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
    case 'rename':
      return updateScene(tour, action.sceneId, (scene) => ({
        ...scene,
        name: withText(scene.name, action.locale, action.text),
      }));
    case 'move':
      return { ...tour, scenes: moveItem(tour.scenes, action.from, action.to) };
    case 'setStart':
      return tour.scenes.some(({ id }) => id === action.sceneId)
        ? { ...tour, startSceneId: action.sceneId }
        : tour;
    case 'setStartView':
      return updateScene(tour, action.sceneId, (scene) => ({ ...scene, initialView: action.view }));
    case 'addLink':
      return updateScene(tour, action.sceneId, (scene) => addLink(scene, action.to, action.at));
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
): { readonly action: DraftAction; readonly item: EditorItem } | undefined => {
  switch (mode) {
    case 'none':
      return undefined;
    case 'door': {
      const kept = scene.links.filter(({ to }) => to !== doorTarget).length;
      return doorTarget === undefined ||
        doorTarget === scene.id ||
        kept >= TOUR_LIMITS.linksPerScene
        ? undefined
        : {
            action: { type: 'addLink', sceneId: scene.id, to: doorTarget, at },
            item: { kind: 'link', index: kept },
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
