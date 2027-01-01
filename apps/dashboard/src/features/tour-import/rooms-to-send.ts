import {
  ROOM_PACK_MAX_BYTES,
  roomPackBytes,
  type TourImportPlan,
  type TourImportRoom,
} from '@uplink/contracts';
import type { ExportFolder } from './export-folder';

/** A room with the files the API asked for, in its order. None of them is read yet. */
export type RoomToSend = {
  readonly id: string;
  readonly files: readonly File[];
  readonly bytes: number;
};

export type RoomFiles =
  | { readonly rooms: readonly RoomToSend[] }
  | { readonly missing: number; readonly example: string }
  | { readonly tooLarge: TourImportRoom };

const isWhole = (file: File | undefined): file is File => file !== undefined && file.size > 0;

/** Finds the files of every room before anything is sent, so half a tour never goes up. */
export const findRoomFiles = async (
  folder: ExportFolder,
  { import: { rooms }, files }: TourImportPlan,
): Promise<RoomFiles> => {
  const found: RoomToSend[] = [];
  const missing: string[] = [];
  for (const { roomId, paths } of files) {
    const inOrder = await Promise.all(paths.map((path) => folder.fileAt(path)));
    const whole = inOrder.filter(isWhole);
    missing.push(...paths.filter((_, index) => !isWhole(inOrder[index])));
    found.push({ id: roomId, files: whole, bytes: roomPackBytes(whole.map(({ size }) => size)) });
  }
  const [example] = missing;
  if (example !== undefined) return { missing: missing.length, example };
  const large = found.find(({ bytes }) => bytes > ROOM_PACK_MAX_BYTES);
  const tooLarge = rooms.find(({ id }) => id === large?.id);
  return tooLarge === undefined ? { rooms: found } : { tooLarge };
};
