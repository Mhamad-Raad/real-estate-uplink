import { isUplinkApiError, type StaffApi } from '@uplink/api-client';
import { encodeRoomPack, ROOM_PACK_CONTENT_TYPE, tourRuleCodes } from '@uplink/contracts';
import { sendFile } from '@/lib/uploads/send-file';
import { createTurns } from '@/lib/uploads/turns';
import { refusedRuleOf } from '@/lib/write-error';
import type { RoomToSend } from './rooms-to-send';

export type RoomProblem = 'unreadable' | 'signed_out' | 'offline' | 'forbidden' | 'failed';

/** How far the sending of a room is on this page. What the API knows of it comes from the import. */
export type SentRoom = {
  readonly state: 'waiting' | 'sending' | 'sent' | 'failed';
  readonly bytes: number;
  readonly sentBytes: number;
  readonly problem?: RoomProblem;
  /** The file it went up as, to tell it from one that was refused before. */
  readonly mediaId?: string;
};

type SenderOptions = {
  readonly api: StaffApi;
  readonly importId: string;
  readonly rooms: readonly RoomToSend[];
  /** Rooms the API has already. They are not sent, unless one turns out to be of no use. */
  readonly arrived: ReadonlySet<string>;
  readonly onChange: (rooms: ReadonlyMap<string, SentRoom>) => void;
  /** The API has the whole room, or knows more than this page: the import is worth reading again. */
  readonly onNews: () => Promise<void>;
};

type Item = {
  readonly room: RoomToSend;
  state: SentRoom['state'];
  sentBytes: number;
  problem?: RoomProblem;
  mediaId?: string;
};

/** Each room is in memory as a whole while it goes up: about 6 MB, at most 80. */
const ROOMS_AT_ONCE = 2;

/** A file that was moved, deleted or changed since the folder was picked. */
class UnreadableFile extends Error {}

const packOf = async ({ files }: RoomToSend) => {
  try {
    const contents = await Promise.all(files.map((file) => file.arrayBuffer()));
    const pack = encodeRoomPack(contents.map((bytes) => new Uint8Array(bytes)));
    return new Blob([pack], { type: ROOM_PACK_CONTENT_TYPE });
  } catch (error) {
    throw new UnreadableFile('A file of the room could not be read', { cause: error });
  }
};

const problemOf = (error: unknown): RoomProblem => {
  if (error instanceof UnreadableFile) return 'unreadable';
  if (!isUplinkApiError(error)) return 'failed';
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return 'signed_out';
    case 'NETWORK':
      return 'offline';
    case 'FORBIDDEN':
      return 'forbidden';
    default:
      return 'failed';
  }
};

/** Packs the rooms of an import and sends them, a few at a time. */
export class RoomSender {
  private readonly items: ReadonlyMap<string, Item>;
  private readonly inTurn = createTurns(ROOMS_AT_ONCE);
  private readonly options: SenderOptions;
  private readonly controller = new AbortController();
  private isSignedOut = false;

  constructor(options: SenderOptions) {
    this.options = options;
    this.items = new Map(
      options.rooms.map((room) => [
        room.id,
        options.arrived.has(room.id)
          ? { room, state: 'sent', sentBytes: room.bytes }
          : { room, state: 'waiting', sentBytes: 0 },
      ]),
    );
  }

  start() {
    this.publish();
    for (const item of this.items.values()) if (item.state === 'waiting') this.queue(item);
  }

  /** Sends a room again: one that stopped goes on, one the API could not use starts over. */
  retry(id: string) {
    const item = this.items.get(id);
    if (item === undefined || item.state === 'waiting' || item.state === 'sending') return;
    if (item.state === 'sent') {
      delete item.mediaId;
      item.sentBytes = 0;
    }
    this.isSignedOut = false;
    item.state = 'waiting';
    delete item.problem;
    this.publish();
    this.queue(item);
  }

  /** Tries the rooms again that stopped, or only those that lost the connection. */
  retryAll(only?: RoomProblem) {
    for (const [id, { problem }] of this.items) {
      if (problem !== undefined && (only === undefined || problem === only)) this.retry(id);
    }
  }

  /** Stops at once. What the API has of the import stays there. */
  close() {
    this.controller.abort();
  }

  private isClosed() {
    return this.controller.signal.aborted;
  }

  private queue(item: Item) {
    void this.inTurn(() => this.sendInTurn(item));
  }

  private publish() {
    if (this.isClosed()) return;
    this.options.onChange(
      new Map(
        [...this.items].map(([id, { room, state, sentBytes, problem, mediaId }]) => [
          id,
          {
            state,
            bytes: room.bytes,
            sentBytes,
            ...(problem !== undefined && { problem }),
            ...(mediaId !== undefined && { mediaId }),
          },
        ]),
      ),
    );
  }

  private async sendInTurn(item: Item) {
    if (this.isClosed()) return;
    if (this.isSignedOut) {
      this.fail(item, 'signed_out');
      return;
    }
    item.state = 'sending';
    this.publish();
    try {
      await this.send(item);
      item.state = 'sent';
      item.sentBytes = item.room.bytes;
      this.publish();
      // Not waited for: a read can hang for long, and the next room has this one's turn.
      void this.options.onNews();
    } catch (error) {
      if (this.isClosed()) return;
      this.fail(item, problemOf(error));
      // The import may have ended, or the house been taken from this photographer.
      if (this.isRefusal(error)) void this.options.onNews();
    }
  }

  private fail(item: Item, problem: RoomProblem) {
    // The others would each fail the same way.
    if (problem === 'signed_out') this.isSignedOut = true;
    item.state = 'failed';
    item.problem = problem;
    this.publish();
  }

  private isRefusal(error: unknown) {
    return (
      isUplinkApiError(error) &&
      ['FORBIDDEN', 'NOT_FOUND', 'VALIDATION_FAILED'].includes(error.code)
    );
  }

  private async send(item: Item) {
    const { api, importId } = this.options;
    const { room, mediaId } = item;
    const file = await packOf(room);
    const { signal } = this.controller;
    signal.throwIfAborted();
    try {
      await sendFile(
        {
          api,
          startUpload: () => api.startTourRoomUpload(importId, room.id, { bytes: file.size }),
        },
        {
          file,
          signal,
          ...(mediaId !== undefined && { mediaId }),
          onStarted: (started) => {
            item.mediaId = started;
          },
          onProgress: (bytes) => {
            item.sentBytes = bytes;
            this.publish();
          },
        },
      );
    } catch (error) {
      // It arrived before: the answer was lost, or another window sent it.
      if (refusedRuleOf(error, tourRuleCodes) !== 'room_already_sent') throw error;
    }
  }
}
