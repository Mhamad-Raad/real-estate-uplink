import { ROOM_PACK_CONTENT_TYPE } from '@uplink/contracts';
import { NotFoundError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import {
  insertUpload,
  openUpload,
  type StartedUpload,
  type StartUploadDependencies,
} from '../../media/application/start-upload.ts';
import { purgeRemoved } from '../../media/application/staff-media-writes.ts';
import { ensureListingTakesTours, roomToSend } from '../domain/tour-import.ts';
import { lockRunningImport } from './staff-tour-imports.ts';
import type { TourDependencies } from './tour-access.ts';

export type SendRoomInput = {
  readonly importId: string;
  readonly roomId: string;
  readonly bytes: number;
};

export type SendRoomDependencies = TourDependencies & StartUploadDependencies;

/** The room to send, its house locked, when this member may send it now. */
const lockRoom = async (
  dependencies: SendRoomDependencies,
  context: StaffContext,
  { importId, roomId }: SendRoomInput,
) => {
  const { tourImport, house } = await lockRunningImport(dependencies, context, importId);
  ensureListingTakesTours(house.status);
  const room = roomToSend(tourImport, roomId);
  if (room === null) throw new NotFoundError('tourImportRoom');
  return { room, listingId: house.id };
};

/**
 * Starts sending one room's pack, as any other file of the house. Also sends a room again that
 * failed or was left unfinished: its earlier file goes.
 */
export const createSendRoom =
  (dependencies: SendRoomDependencies) =>
  async (context: StaffContext, input: SendRoomInput): Promise<StartedUpload> => {
    const { media, jobs, imports, transactions } = dependencies;
    const { listingId } = await transactions.run(() => lockRoom(dependencies, context, input));
    const upload = {
      listingId,
      kind: 'panorama',
      contentType: ROOM_PACK_CONTENT_TYPE,
      bytes: input.bytes,
    } as const;
    return openUpload(dependencies, upload, (opened) =>
      transactions.run(async () => {
        const { room } = await lockRoom(dependencies, context, input);
        const earlier = room.file === null ? null : await media.findById(room.file.id);
        const inserted = await insertUpload(dependencies, context, upload, opened);
        await imports.setRoomFile(input.importId, room.id, inserted.id);
        if (earlier !== null) {
          await media.remove(earlier.id);
          await purgeRemoved(jobs, earlier);
        }
        return inserted;
      }),
    );
  };
