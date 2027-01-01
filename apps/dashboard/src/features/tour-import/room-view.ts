import type { TourImport, TourImportRoom } from '@uplink/contracts';
import type { RoomProblem, SentRoom } from './room-sender';

/** What a room's row says, from what the API knows and what this page is doing. */
export type RoomView =
  | { readonly kind: 'waiting' | 'preparing' | 'ready' | 'unsent' }
  | { readonly kind: 'sending'; readonly percent: number }
  | { readonly kind: 'stopped'; readonly problem: RoomProblem }
  | { readonly kind: 'refused'; readonly failure: NonNullable<TourImportRoom['failure']> };

/** Whether rooms go up by themselves still; after the session ended, or a refusal, a person must act. */
export const hasRoomsToSend = (sent: ReadonlyMap<string, SentRoom>) => {
  const rooms = [...sent.values()];
  return (
    !rooms.some(({ problem }) => problem === 'signed_out') &&
    rooms.some(
      ({ state, problem }) => state === 'waiting' || state === 'sending' || problem === 'offline',
    )
  );
};

const percentOf = ({ bytes, sentBytes }: SentRoom) =>
  Math.min(100, Math.floor((sentBytes / bytes) * 100));

/**
 * Sent from here, and the import says nothing of it yet. A refusal counts only when it was read after
 * the room was there; before that, it is of an earlier file.
 */
const isJustSent = ({ status }: TourImportRoom, sent: SentRoom | undefined, readAt: number) =>
  sent?.state === 'sent' &&
  (status !== 'failed' || (sent.sentAt !== undefined && readAt <= sent.sentAt));

/** `readAt`: when the import was read that `room` is of. */
export const viewOfRoom = (
  room: TourImportRoom,
  sent: SentRoom | undefined,
  readAt: number,
): RoomView => {
  if (room.status === 'ready') return { kind: 'ready' };
  if (room.status === 'processing') return { kind: 'preparing' };
  if (sent?.state === 'waiting') return { kind: 'waiting' };
  if (sent?.state === 'sending') return { kind: 'sending', percent: percentOf(sent) };
  if (sent?.state === 'failed') return { kind: 'stopped', problem: sent.problem ?? 'failed' };
  if (isJustSent(room, sent, readAt)) return { kind: 'preparing' };
  if (room.status === 'failed') {
    return { kind: 'refused', failure: room.failure ?? 'processing_failed' };
  }
  return { kind: 'unsent' };
};

export type ShownRoom = { readonly room: TourImportRoom; readonly view: RoomView };

const isKind =
  (...kinds: RoomView['kind'][]) =>
  (shown: ShownRoom) =>
    kinds.includes(shown.view.kind);

/**
 * How much of a room is done, from 0 to 1. Sending it is one half and preparing it the other, so the
 * whole import has one scale that only goes back when a room is refused: that one starts over.
 */
const doneOf = ({ room, view }: ShownRoom, sent: ReadonlyMap<string, SentRoom>) => {
  switch (view.kind) {
    case 'ready':
      return 1;
    case 'preparing':
      return 0.5;
    case 'sending':
    case 'waiting':
    case 'stopped': {
      const own = sent.get(room.id);
      return own === undefined ? 0 : Math.min(1, own.sentBytes / own.bytes) / 2;
    }
    case 'refused':
    case 'unsent':
      return 0;
  }
};

/** The whole import in a few numbers. */
export const summaryOf = (
  { rooms }: TourImport,
  sent: ReadonlyMap<string, SentRoom>,
  readAt: number,
) => {
  const shown = rooms.map((room) => ({ room, view: viewOfRoom(room, sent.get(room.id), readAt) }));
  const ready = shown.filter(isKind('ready')).length;
  const arrived = shown.filter(isKind('ready', 'preparing')).length;
  const done = shown.reduce((sum, room) => sum + doneOf(room, sent), 0);
  return {
    shown,
    arrived,
    ready,
    hasAll: arrived === rooms.length,
    isSending: shown.some(isKind('waiting', 'sending')),
    /** Rooms this page cannot send, as it does not have the folder. */
    needsFolder: shown.some(isKind('unsent')),
    /** Rooms that stopped or were refused. */
    troubled: shown.filter(isKind('stopped', 'refused')).length,
    percent: rooms.length === 0 ? 0 : Math.floor((done / rooms.length) * 100),
  };
};

export type ImportSummary = ReturnType<typeof summaryOf>;
