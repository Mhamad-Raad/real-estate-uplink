import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { TourRuleError } from './tour-errors.ts';

export type LocalizedText = {
  readonly ckb: string;
  readonly ar?: string | undefined;
  readonly en?: string | undefined;
};
/** Where to look, in radians, as the tour viewer counts them. */
export type Direction = { readonly yaw: number; readonly pitch: number };
export type Door = Direction & { readonly to: string };

/** Storage keys of a room's images. They never change: another picture is another file. */
export type RoomImages = {
  readonly baseKey: string;
  readonly tiles: {
    readonly folderKey: string;
    readonly levels: readonly {
      readonly width: number;
      readonly cols: number;
      readonly rows: number;
    }[];
  };
};

export type Hotspot = Direction & {
  readonly id: string;
  readonly title: LocalizedText;
  readonly body?: LocalizedText | undefined;
};

/** What staff may change of a room. */
export type SceneEdit = {
  /** `room-<n>`, unique in the tour. */
  readonly id: string;
  readonly name: LocalizedText;
  readonly floor: number;
  readonly initialView: Direction;
  readonly links: readonly Door[];
  readonly hotspots: readonly Hotspot[];
};

export type TourScene = SceneEdit & {
  readonly mediaId: string;
  /** The room's id in the folder it came from; null for one that did not come from a folder. */
  readonly sourceRoomId: string | null;
  /** Staff wrote the name, so a newer folder keeps it. A name we made never counts as theirs. */
  readonly isNameByStaff: boolean;
  readonly images: RoomImages;
};

/** What staff work on. */
export type Draft = { readonly startSceneId: string; readonly scenes: readonly TourScene[] };

/** A room as customers get it: nothing of the folder it came from, no floor, no info text. */
export type PublishedScene = Omit<SceneEdit, 'floor' | 'hotspots'> &
  RoomImages & {
    readonly mediaId: string;
    readonly hotspots: readonly Omit<Hotspot, 'body'>[];
  };
export type PublishedTour = {
  readonly startSceneId: string;
  readonly scenes: readonly PublishedScene[];
};

/** A house's tour: its draft, and beside it the copy customers see, made when staff publish. */
export type Tour = Draft & {
  readonly id: string;
  readonly listingId: string;
  readonly version: number;
  readonly published: { readonly tour: PublishedTour; readonly version: number } | null;
  /** When it was last published, also after it was hidden again. */
  readonly publishedAt: Date | null;
  readonly updatedAt: Date;
};

export const ensureVersion = (tour: Tour, version: number) => {
  if (tour.version !== version) throw new VersionConflictError('tour');
};

/** Customers see an earlier version than the draft. */
export const hasUnpublishedChanges = ({ published, version }: Tour) =>
  published !== null && published.version !== version;

const isSameText = (a: LocalizedText, b: LocalizedText) =>
  a.ckb === b.ckb && a.ar === b.ar && a.en === b.en;

/** The draft after a save. A save names rooms the tour has; it may leave some out, never add one. */
export const editDraft = (
  tour: Tour,
  edit: { readonly startSceneId: string; readonly scenes: readonly SceneEdit[] },
): Tour => {
  const known = new Map(tour.scenes.map((scene) => [scene.id, scene]));
  const scenes = edit.scenes.map((changes): TourScene => {
    const scene = known.get(changes.id);
    if (scene === undefined) throw new TourRuleError('room_unknown');
    const isNameByStaff = scene.isNameByStaff || !isSameText(scene.name, changes.name);
    return { ...scene, ...changes, isNameByStaff };
  });
  return { ...tour, startSceneId: edit.startSceneId, scenes, version: tour.version + 1 };
};

const publishedScene = (scene: TourScene): PublishedScene => ({
  id: scene.id,
  mediaId: scene.mediaId,
  name: scene.name,
  initialView: scene.initialView,
  baseKey: scene.images.baseKey,
  tiles: scene.images.tiles,
  links: scene.links,
  hotspots: scene.hotspots.map(({ id, yaw, pitch, title }) => ({ id, yaw, pitch, title })),
});

/** Copies the draft for customers. `isWalkable`: every room can be reached and no door is broken. */
export const publish = (tour: Tour, isWalkable: boolean, now: Date): Tour => {
  if (!isWalkable) throw new TourRuleError('tour_not_walkable');
  const version = tour.version + 1;
  const { startSceneId, scenes } = tour;
  const copy = { startSceneId, scenes: scenes.map(publishedScene) };
  return { ...tour, version, published: { tour: copy, version }, publishedAt: now };
};

/** Customers no longer see a tour of the house; the draft stays as it is. */
export const hide = (tour: Tour): Tour => ({
  ...tour,
  version: tour.version + 1,
  published: null,
});

/** The files a tour needs, for its draft or for customers. */
export const filesInUse = (tour: Tour | null): ReadonlySet<string> =>
  new Set(
    [...(tour?.scenes ?? []), ...(tour?.published?.tour.scenes ?? [])].map(
      (scene) => scene.mediaId,
    ),
  );

/**
 * Whether customers may have seen this file: it is in the copy they see, or it was ready in the
 * draft when a tour that is hidden now was last published. Publishing copies the whole draft, so a
 * published copy tells it all; nothing is kept of a hidden one but its time.
 */
export const mayHaveBeenSeen = (
  { scenes, published, publishedAt }: Tour,
  file: { readonly id: string; readonly updatedAt: Date },
) => {
  const has = (rooms: readonly { readonly mediaId: string }[]) =>
    rooms.some(({ mediaId }) => mediaId === file.id);
  if (published !== null) return has(published.tour.scenes);
  return publishedAt !== null && file.updatedAt <= publishedAt && has(scenes);
};

/** What the audit log keeps of a tour: its size and state, not every room. */
export const tourSnapshot = (tour: Tour) => ({
  listingId: tour.listingId,
  status: tour.published === null ? 'draft' : 'published',
  version: tour.version,
  rooms: tour.scenes.length,
  startSceneId: tour.startSceneId,
});
