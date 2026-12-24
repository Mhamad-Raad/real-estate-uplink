/**
 * Serves the generated test panoramas for the tour spike, on this machine only. Android reaches it
 * after `adb reverse tcp:<port> tcp:<port>`, or the emulator at 10.0.2.2; the iOS simulator
 * through localhost.
 *
 * With `UPLINK_PRIVATE_SAMPLES` set to the private samples folder (an absolute path outside the
 * repo), it also serves those houses' room images and photos under `/private/`.
 */
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { assertOutsideRepo } from '@uplink/contracts/samples/outside-repo';
import { PRIVATE_SAMPLES_DIR, TEST_TOUR_DIR, TEST_TOUR_PORT } from './test-tour-layout.ts';
import { answerFor, isInside } from './test-tour-routes.ts';

if (PRIVATE_SAMPLES_DIR !== undefined) assertOutsideRepo(PRIVATE_SAMPLES_DIR, import.meta.dirname);
const folders = { testTour: TEST_TOUR_DIR, privateSamples: PRIVATE_SAMPLES_DIR };

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

const refuse = (response: ServerResponse, status: 403 | 404) => {
  response.writeHead(status, status === 404 ? { 'Access-Control-Allow-Origin': '*' } : {}).end();
};

/** The file's size, refused when a link inside the folder points out of it. */
const sizeInside = async (file: string, root: string) => {
  const [real, realRoot] = await Promise.all([realpath(file), realpath(root)]);
  if (!isInside(realRoot, real)) throw new Error('the file links out of its folder');
  return (await stat(real)).size;
};

const server = createServer((request, response) => {
  const answer = answerFor(
    {
      method: request.method,
      url: request.url,
      host: request.headers.host,
      origin: request.headers.origin,
    },
    folders,
    TEST_TOUR_PORT,
  );
  if (answer.kind === 'refuse') {
    refuse(response, answer.status);
    return;
  }
  const { file, root, headers } = answer;
  sizeInside(file, root).then(
    (size) => {
      response.writeHead(200, { ...headers, 'Content-Length': size });
      // A file that vanished or a phone that hung up ends this response only, not the server.
      pipeline(createReadStream(file), response).then(
        () => {
          console.log(`200 ${request.url ?? ''}`);
        },
        (error: unknown) => {
          console.log(`--- ${request.url ?? ''} (${describe(error)})`);
          response.destroy();
        },
      );
    },
    (error: unknown) => {
      console.log(`404 ${request.url ?? ''} (${describe(error)})`);
      refuse(response, 404);
    },
  );
});

server.listen(TEST_TOUR_PORT, '127.0.0.1', () => {
  console.log(`Test tour on http://localhost:${String(TEST_TOUR_PORT)} from ${TEST_TOUR_DIR}`);
  if (PRIVATE_SAMPLES_DIR !== undefined) console.log('Private samples under /private/');
});
