import type { ViewDirection } from '@uplink/contracts';
import { directionFromPano2vr } from './directions.ts';
import type { Pano2vrTour } from './pano-xml.ts';
import { roomNames } from './room-names.ts';

/** A room as our tour has it, before its images, its floor and its other languages are known. */
export type ImportedScene = {
  /** `room-<n>`, in the order of the file. */
  readonly id: string;
  /** Pano2VR's id of the room, to find it again in a newer export. For staff only. */
  readonly roomId: string;
  /** In English; null when the export has no name for the room. */
  readonly name: string | null;
  readonly initialView: ViewDirection;
  readonly links: readonly (ViewDirection & { readonly to: string })[];
};

export type ImportedTour = {
  readonly startSceneId: string;
  readonly scenes: readonly ImportedScene[];
};

/** Our tour from Pano2VR's: our scene ids, our directions, and names by Pano2VR room id. */
export const tourFromPano2vr = (
  { startId, rooms }: Pano2vrTour,
  names?: ReadonlyMap<string, string>,
): ImportedTour => {
  const ids = new Map(rooms.map(({ id }, index) => [id, `room-${String(index + 1)}`]));
  const nameOf = roomNames(rooms, names);
  const sceneOf = (roomId: string) => {
    const id = ids.get(roomId);
    if (id === undefined) throw new Error('A door or the start leads to a room not in the tour.');
    return id;
  };
  return {
    startSceneId: sceneOf(startId),
    scenes: rooms.map((room) => ({
      id: sceneOf(room.id),
      roomId: room.id,
      name: nameOf.get(room.id) ?? null,
      initialView: directionFromPano2vr(room.start),
      links: room.links.map((link) => ({ to: sceneOf(link.to), ...directionFromPano2vr(link) })),
    })),
  };
};
