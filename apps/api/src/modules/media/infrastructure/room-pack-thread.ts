/** Runs in a thread of its own (see `room-pack-runner.ts`): renders one room pack, then ends. */
import { parentPort, workerData } from 'node:worker_threads';
import { MediaRejection } from '../domain/media-errors.ts';
import { renderRoomPackFiles } from './render-room-pack.ts';
import type { FromThread, RoomPackTask, ToThread } from './room-pack-messages.ts';

if (parentPort === null) throw new Error('This file runs as a thread.');
const port = parentPort;
const { pack, facts } = workerData as RoomPackTask;

const waiting = new Map<number, () => void>();
port.on('message', ({ stored }: ToThread) => {
  waiting.get(stored)?.();
  waiting.delete(stored);
});
const send = (message: FromThread) => {
  port.postMessage(message);
};

let files = 0;
try {
  await renderRoomPackFiles(pack, facts, (path, { body, contentType }) => {
    files += 1;
    const id = files;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      send({ type: 'file', id, path, body, contentType });
    });
  });
  send({ type: 'done' });
} catch (error) {
  if (!(error instanceof MediaRejection)) throw error;
  const reason = error.cause instanceof Error ? error.cause.message : error.message;
  send({ type: 'refused', failure: error.failure, reason });
}
port.close();
