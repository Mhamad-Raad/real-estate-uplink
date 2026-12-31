import type { RoomPackFacts } from '../application/ports.ts';
import type { MediaFailure } from '../domain/media.ts';

/** What the thread starts with. */
export type RoomPackTask = { readonly pack: Uint8Array; readonly facts: RoomPackFacts };

/** What the thread tells the worker. An error of ours is thrown instead and ends the thread. */
export type FromThread =
  | {
      readonly type: 'file';
      readonly id: number;
      readonly path: string;
      readonly body: Uint8Array;
      readonly contentType: string;
    }
  | { readonly type: 'refused'; readonly failure: MediaFailure; readonly reason: string }
  | { readonly type: 'done' };

/** File `id` is stored, so the thread may go on: few files wait in memory at a time. */
export type ToThread = { readonly stored: number };
