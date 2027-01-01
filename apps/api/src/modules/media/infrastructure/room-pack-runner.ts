import { Worker } from 'node:worker_threads';
import type { ImageProcessor } from '../application/ports.ts';
import { assertNever } from '../../../shared/kernel/assert-never.ts';
import { MediaRejection } from '../domain/media-errors.ts';
import type { FromThread, RoomPackTask, ToThread } from './room-pack-messages.ts';

/** A room takes seconds; a slow storage may take minutes. The queue gives a job half an hour. */
const TIME_LIMIT_MS = 10 * 60 * 1000;
/** Pixels are kept outside the heap; what is left in it is small. */
const HEAP_LIMIT_MB = 256;

/** Under `node --watch` (`pnpm dev`) Node reports each file the thread loads on the same channel. */
const isOurs = (message: object): message is FromThread => 'type' in message;

/**
 * Renders a room pack in a thread, so that the worker keeps sending emails and watching backups
 * meanwhile. The files come back here to be stored. Whatever happens in the thread ends as an error
 * of this one job: a refused file as `MediaRejection`, anything else as an error the queue retries.
 */
export const renderRoomPackInThread: ImageProcessor['roomPack'] = async (pack, facts, write) => {
  const task: RoomPackTask = { pack, facts };
  const thread = new Worker(new URL('./room-pack-thread.ts', import.meta.url), {
    workerData: task,
    resourceLimits: { maxOldGenerationSizeMb: HEAP_LIMIT_MB },
  });
  const { promise, resolve, reject } = Promise.withResolvers<undefined>();
  const timer = setTimeout(() => {
    reject(new Error('Rendering the room took too long.'));
  }, TIME_LIMIT_MS);
  thread.on('message', (message: object) => {
    if (!isOurs(message)) return;
    switch (message.type) {
      case 'file': {
        const { id, path, body, contentType } = message;
        write(path, { body, contentType }).then(() => {
          const answer: ToThread = { stored: id };
          thread.postMessage(answer);
        }, reject);
        return;
      }
      case 'refused':
        reject(new MediaRejection(message.failure, { cause: new Error(message.reason) }));
        return;
      case 'done':
        resolve(undefined);
        return;
      default:
        assertNever(message);
    }
  });
  thread.once('error', reject);
  // After a result this changes nothing; without one the thread ended too early.
  thread.once('exit', () => {
    reject(new Error('The room thread ended without a result.'));
  });
  try {
    await promise;
  } finally {
    clearTimeout(timer);
    await thread.terminate();
  }
};
