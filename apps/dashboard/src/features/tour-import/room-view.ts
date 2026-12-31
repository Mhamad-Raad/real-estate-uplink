import type { TourImport, TourImportRoom } from '@uplink/contracts';
import type { RoomProblem, SentRoom } from './room-sender';

/** What a room's row says, from what the API knows and what this page is doing. */
export type RoomView =
  | { readonly kind: 'waiting' | 'preparing' | 'ready' | 'unsent' }
  | { readonly kind: 'sending'; readonly percent: number }
  | { readonly kind: 'stopped'; readonly problem: RoomProblem }
  | { readonly kind: 'refused'; readonly failure: NonNullable<TourImportRoom['failure']> };

const percentOf = ({ bytes, sentBytes }: SentRoom) =>
  Math.min(100, Math.floor((sentBytes / bytes) * 100));

export const viewOfRoom = (room: TourImportRoom, sent: SentRoom | undefined): RoomView => {
  if (room.status === 'ready') return { kind: 'ready' };
  if (room.status === 'processing') return { kind: 'preparing' };
  if (sent?.state === 'waiting') return { kind: 'waiting' };
  if (sent?.state === 'sending') return { kind: 'sending', percent: percentOf(sent) };
  if (sent?.state === 'failed') return { kind: 'stopped', problem: sent.problem ?? 'failed' };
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

/** The whole import in a few numbers. */
export const summaryOf = ({ rooms }: TourImport, sent: ReadonlyMap<string, SentRoom>) => {
  const shown = rooms.map((room) => ({ room, view: viewOfRoom(room, sent.get(room.id)) }));
  const sizes = [...sent.values()];
  const total = sizes.reduce((sum, { bytes }) => sum + bytes, 0);
  const done = shown.reduce((sum, { room, view }) => {
    const own = sent.get(room.id);
    if (own === undefined) return sum;
    return sum + (view.kind === 'preparing' || view.kind === 'ready' ? own.bytes : own.sentBytes);
  }, 0);
  const ready = shown.filter(isKind('ready')).length;
  const arrived = shown.filter(isKind('ready', 'preparing')).length;
  const hasAll = arrived === rooms.length;
  return {
    shown,
    arrived,
    ready,
    hasAll,
    isSending: shown.some(isKind('waiting', 'sending')),
    /** Rooms this page cannot send, as it does not have the folder. */
    needsFolder: shown.some(isKind('unsent')),
    hasTrouble: shown.some(isKind('stopped', 'refused')),
    percent: hasAll
      ? Math.floor((ready / rooms.length) * 100)
      : total > 0
        ? Math.floor((done / total) * 100)
        : Math.floor((arrived / rooms.length) * 100),
  };
};

export type ImportSummary = ReturnType<typeof summaryOf>;
