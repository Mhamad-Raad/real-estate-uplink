import { createServer, request } from 'node:http';
import { pipeline } from 'node:stream/promises';

/**
 * The one address phones on the same Wi-Fi use during a demo. The API, the storage and the
 * dashboard listen on this computer only and stay that way: this passes on reads of what is public
 * anyway, the public API and the public media bucket, and answers 404 to everything else.
 */

export const PUBLIC_API = '/v1/public/';
export const PUBLIC_MEDIA = '/uplink-media-public/';

/** What a phone may send that changes the answer. Cookies and sign-ins never go through. */
const PASSED_ON = ['accept', 'accept-language', 'if-none-match', 'if-modified-since', 'range'];
/** What comes back. Lengths are set anew, as addresses in an answer may change it. */
const PASSED_BACK = [
  'accept-ranges',
  'cache-control',
  'content-range',
  'content-type',
  'etag',
  'last-modified',
  'retry-after',
  'vary',
  'x-request-id',
];

/** Longer than any answer rests, shorter than a visitor waits. */
const TIME_LIMIT_MS = 15_000;
/** Enough for a few phones, and not for a flood. */
const MAX_CONNECTIONS = 200;

const pick = (headers, names) =>
  Object.fromEntries(names.flatMap((name) => (headers[name] ? [[name, headers[name]]] : [])));

const refuse = (response, status) => {
  response.writeHead(status, { 'content-type': 'text/plain' }).end();
};

/** Where a path leads, or undefined. `new URL` has already resolved every plain `..`. */
const targetOf = (url, { api, storage }) => {
  // A slash in disguise, which only the server behind this one would turn into a way out.
  if (/%2f|%5c/i.test(url.pathname)) return undefined;
  if (url.pathname.startsWith(PUBLIC_API)) return `${api}${url.pathname}${url.search}`;
  // Without the query: with one, the storage has other answers than the file.
  if (url.pathname.startsWith(PUBLIC_MEDIA)) return `${storage}${url.pathname}`;
  return undefined;
};

/**
 * The pieces of an answer, calling `onLate` when the server is silent too long before the next one.
 * While the phone is still reading the last piece nobody asks for the next, so that time is free.
 */
const inTime = async function* (answer, { limitMs, onLate }) {
  const pieces = answer[Symbol.asyncIterator]();
  for (;;) {
    const timer = setTimeout(onLate, limitMs);
    const { value, done } = await pieces.next().finally(() => clearTimeout(timer));
    if (done) return;
    yield value;
  }
};

/** Sends the API's answer with this gateway's address in place of the storage's. */
const sendText = async (pieces, response, { status, headers, rewrite }) => {
  const chunks = [];
  for await (const chunk of pieces) chunks.push(chunk);
  const body = Buffer.from(rewrite(Buffer.concat(chunks).toString('utf8')));
  response.writeHead(status, { ...headers, 'content-length': body.length }).end(body);
};

const passBack = async (answer, response, { isHead, rewrite, ...limit }) => {
  const pieces = inTime(answer, limit);
  const status = answer.statusCode;
  const headers = pick(answer.headers, PASSED_BACK);
  const isRewritten = answer.headers['content-type']?.startsWith('application/json') === true;
  if (isRewritten && !isHead) return sendText(pieces, response, { status, headers, rewrite });
  // The length of a rewritten answer is not known from its head alone.
  const length = isRewritten ? {} : pick(answer.headers, ['content-length']);
  response.writeHead(status, { ...headers, ...length });
  // Unlike `pipe`, this also ends the phone's side when the storage breaks off.
  return pipeline(pieces, response);
};

/**
 * @param {{ host: string, port: number, api: string, storage: string, timeLimitMs?: number }} options
 * `api` and `storage` are origins on this computer. `timeLimitMs` is how long they may be silent.
 */
export const createGateway = ({ host, port, api, storage, timeLimitMs = TIME_LIMIT_MS }) => {
  const own = `http://${host}:${port}`;
  const rewrite = (text) => text.replaceAll(`${storage}${PUBLIC_MEDIA}`, `${own}${PUBLIC_MEDIA}`);
  const server = createServer((incoming, response) => {
    // Another name for this address would let any web page read through a visitor's browser.
    if (incoming.headers.host !== `${host}:${port}`) return refuse(response, 421);
    if (incoming.method !== 'GET' && incoming.method !== 'HEAD') return refuse(response, 405);
    if (!URL.canParse(incoming.url, own)) return refuse(response, 400);
    const target = targetOf(new URL(incoming.url, own), { api, storage });
    if (target === undefined) return refuse(response, 404);
    const headers = {
      ...pick(incoming.headers, PASSED_ON),
      // The API counts requests by address (it runs with TRUST_PROXY=1).
      'x-forwarded-for': incoming.socket.remoteAddress ?? '',
    };
    const isHead = incoming.method === 'HEAD';
    let isLate = false;
    const onLate = () => {
      isLate = true;
      outgoing.destroy();
    };
    const outgoing = request(target, { method: incoming.method, headers }, (answer) => {
      clearTimeout(firstWord);
      const options = { isHead, rewrite, limitMs: timeLimitMs, onLate };
      passBack(answer, response, options).catch(() => response.destroy());
    });
    const firstWord = setTimeout(onLate, timeLimitMs);
    outgoing.on('close', () => clearTimeout(firstWord));
    outgoing.on('error', () => {
      if (response.headersSent) response.destroy();
      else refuse(response, isLate ? 504 : 502);
    });
    response.on('close', () => outgoing.destroy());
    outgoing.end();
  });
  server.maxConnections = MAX_CONNECTIONS;
  return server;
};
