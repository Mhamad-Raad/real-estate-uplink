/**
 * Serves the generated test panoramas for the tour spike, on this machine only. Android reaches it
 * after `adb reverse tcp:<port> tcp:<port>`; the iOS simulator through localhost.
 */
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { join, normalize, sep } from 'node:path';
import { TEST_TOUR_DIR, TEST_TOUR_PORT } from './test-tour-layout.ts';

const SAFE_PATH = /^\/[a-z0-9-]+\/(base\.jpg|tiles\/\d+\/\d+_\d+\.jpg)$/;

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

const send = (response: ServerResponse, status: number) => {
  response.writeHead(status, { 'Access-Control-Allow-Origin': '*' }).end();
};

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  const file = normalize(join(TEST_TOUR_DIR, path));
  if (
    request.method !== 'GET' ||
    !SAFE_PATH.test(path) ||
    !file.startsWith(TEST_TOUR_DIR.replace(/\/$/, sep))
  ) {
    send(response, 404);
    return;
  }
  stat(file).then(
    ({ size }) => {
      response.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': size,
        'Access-Control-Allow-Origin': '*',
        // Like the real media host: files never change under the same name.
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      // A file that vanished or a phone that hung up ends this response only, not the server.
      pipeline(createReadStream(file), response).then(
        () => {
          console.log(`200 ${path}`);
        },
        (error: unknown) => {
          console.log(`--- ${path} (${describe(error)})`);
          response.destroy();
        },
      );
    },
    (error: unknown) => {
      console.log(`404 ${path} (${describe(error)})`);
      send(response, 404);
    },
  );
});

server.listen(TEST_TOUR_PORT, '127.0.0.1', () => {
  console.log(`Test tour on http://localhost:${TEST_TOUR_PORT} from ${TEST_TOUR_DIR}`);
});
