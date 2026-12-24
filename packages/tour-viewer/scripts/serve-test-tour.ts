/**
 * Serves the generated test panoramas for the tour spike, on this machine only. Android reaches it
 * after `adb reverse tcp:<port> tcp:<port>`; the iOS simulator through localhost.
 *
 * With `UPLINK_PRIVATE_SAMPLES` set to the private samples folder (outside the repo), it also
 * serves those houses' rooms and photos under `/private/`.
 */
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { join, normalize, sep } from 'node:path';
import { PRIVATE_SAMPLES_DIR, TEST_TOUR_DIR, TEST_TOUR_PORT } from './test-tour-layout.ts';

const SAFE_PATH = /^\/[a-z0-9-]+\/(base\.jpg|tiles\/\d+\/\d+_\d+\.jpg)$/;
const PRIVATE_PATH =
  /^\/private(\/house-\d{1,3}\/(?:rooms\/room-\d{1,3}\/(?:base\.jpg|tiles\/\d\/\d{1,3}_\d{1,3}\.jpg)|photos\/photo-\d{1,2}\.jpg))$/;

const inside = (folder: string, path: string) => {
  const file = normalize(join(folder, path));
  return file.startsWith(folder.replace(/\/$/, '').concat(sep)) ? file : undefined;
};

/** The file a request asks for, or undefined for anything this server does not serve. */
const fileFor = (path: string) => {
  if (SAFE_PATH.test(path)) return inside(TEST_TOUR_DIR, path);
  const privatePath = PRIVATE_PATH.exec(path)?.[1];
  if (privatePath === undefined || PRIVATE_SAMPLES_DIR === undefined) return undefined;
  return inside(PRIVATE_SAMPLES_DIR, privatePath);
};

// Private photos and rooms may be read only by pages served from this computer (the dashboard in
// development, the viewer page), never by a website open in the same browser.
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d{1,5})?$/;

const allowedOrigin = (path: string, origin: string | undefined) => {
  if (!path.startsWith('/private/')) return '*';
  return origin !== undefined && LOCAL_ORIGIN.test(origin) ? origin : undefined;
};

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

const send = (response: ServerResponse, status: number) => {
  response.writeHead(status, { 'Access-Control-Allow-Origin': '*' }).end();
};

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  const file = fileFor(path);
  if (request.method !== 'GET' || file === undefined) {
    send(response, 404);
    return;
  }
  const origin = allowedOrigin(path, request.headers.origin);
  stat(file).then(
    ({ size }) => {
      response.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': size,
        ...(origin !== undefined && { 'Access-Control-Allow-Origin': origin }),
        Vary: 'Origin',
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
  if (PRIVATE_SAMPLES_DIR !== undefined) console.log('Private samples under /private/');
});
