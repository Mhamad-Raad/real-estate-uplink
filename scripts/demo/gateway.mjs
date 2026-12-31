import { createServer, request } from 'node:http';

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

/** Sends the API's answer with this gateway's address in place of the storage's. */
const sendText = async (answer, response, headers, rewrite) => {
  const chunks = [];
  for await (const chunk of answer) chunks.push(chunk);
  const body = Buffer.from(rewrite(Buffer.concat(chunks).toString('utf8')));
  response.writeHead(answer.statusCode, { ...headers, 'content-length': body.length }).end(body);
};

const passBack = (answer, response, rewrite) => {
  const headers = pick(answer.headers, PASSED_BACK);
  if (answer.headers['content-type']?.startsWith('application/json')) {
    return sendText(answer, response, headers, rewrite);
  }
  const length = pick(answer.headers, ['content-length']);
  response.writeHead(answer.statusCode, { ...headers, ...length });
  answer.pipe(response);
  return Promise.resolve();
};

/**
 * @param {{ host: string, port: number, api: string, storage: string }} options `api` and
 * `storage` are origins on this computer.
 */
export const createGateway = ({ host, port, api, storage }) => {
  const own = `http://${host}:${port}`;
  const rewrite = (text) => text.replaceAll(`${storage}${PUBLIC_MEDIA}`, `${own}${PUBLIC_MEDIA}`);
  return createServer((incoming, response) => {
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
    const outgoing = request(target, { method: incoming.method, headers }, (answer) => {
      passBack(answer, response, rewrite).catch(() => response.destroy());
    });
    outgoing.on('error', () => {
      if (response.headersSent) response.destroy();
      else refuse(response, 502);
    });
    response.on('close', () => outgoing.destroy());
    outgoing.end();
  });
};
