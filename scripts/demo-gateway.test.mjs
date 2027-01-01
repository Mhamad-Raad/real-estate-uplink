import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { after, before, test } from 'node:test';
import { createGateway } from './demo/gateway.mjs';
import { lanAddresses } from './demo/lan-address.mjs';

const HOST = '127.0.0.1';
const servers = [];
const seen = [];

const listen = (server) =>
  new Promise((resolve) => {
    servers.push(server);
    server.listen(0, HOST, () => resolve(server.address().port));
  });

/** A free port, so that the gateway can be told its own address before it listens. */
const freePort = async () => {
  const server = createServer();
  const port = await new Promise((resolve) => {
    server.listen(0, HOST, () => resolve(server.address().port));
  });
  await new Promise((resolve) => server.close(resolve));
  return port;
};

let port;
let storage;

before(async () => {
  storage = `http://${HOST}:${await listen(
    createServer((incoming, response) => {
      seen.push(['storage', incoming.url, incoming.headers]);
      response.writeHead(incoming.url.endsWith('gone.jpg') ? 404 : 200, {
        'content-type': 'image/jpeg',
        'content-length': 3,
      });
      response.end(incoming.method === 'HEAD' ? undefined : Buffer.from([0xff, 0xd8, 0xff]));
    }),
  )}`;
  const api = `http://${HOST}:${await listen(
    createServer((incoming, response) => {
      seen.push(['api', incoming.url, incoming.headers]);
      response.writeHead(200, { 'content-type': 'application/json', 'set-cookie': 'a=b' });
      response.end(JSON.stringify({ name: 'هۆڵ', url: `${storage}/uplink-media-public/a.jpg` }));
    }),
  )}`;
  port = await freePort();
  const gateway = createGateway({ host: HOST, port, api, storage });
  servers.push(gateway);
  await new Promise((resolve) => gateway.listen(port, HOST, resolve));
});

after(() => {
  for (const server of servers) server.close();
});

/** Sends the path as it is written: `fetch` would tidy it first. */
const ask = (path, { method = 'GET', headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const outgoing = request({ host: HOST, port, path, method, headers }, (answer) => {
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk));
      answer.on('end', () =>
        resolve({
          status: answer.statusCode,
          headers: answer.headers,
          body: Buffer.concat(chunks),
        }),
      );
    });
    outgoing.on('error', reject);
    outgoing.end();
  });

test('passes on public reads, with media addresses a phone can reach', async () => {
  const answer = await ask('/v1/public/listings?cityId=1', { headers: { cookie: 'session=1' } });
  assert.equal(answer.status, 200);
  assert.deepEqual(JSON.parse(answer.body), {
    name: 'هۆڵ',
    url: `http://${HOST}:${port}/uplink-media-public/a.jpg`,
  });
  assert.equal(answer.headers['set-cookie'], undefined);
  const [, url, headers] = seen.at(-1);
  assert.equal(url, '/v1/public/listings?cityId=1');
  assert.equal(headers.cookie, undefined);
  assert.equal(headers['x-forwarded-for'], HOST);
});

test('an address the phone claims for itself is not passed on', async () => {
  await ask('/v1/public/areas', { headers: { 'x-forwarded-for': '1.2.3.4' } });
  assert.equal(seen.at(-1)[2]['x-forwarded-for'], HOST);
});

test('serves files of the public bucket, without the query', async () => {
  const answer = await ask('/uplink-media-public/tours/a.jpg?list-type=2');
  assert.deepEqual([...answer.body], [0xff, 0xd8, 0xff]);
  assert.equal(seen.at(-1)[1], '/uplink-media-public/tours/a.jpg');
  assert.equal((await ask('/uplink-media-public/gone.jpg')).status, 404);
  assert.equal((await ask('/uplink-media-public/a.jpg', { method: 'HEAD' })).status, 200);
});

test('everything else stays on this computer', async () => {
  const count = seen.length;
  const paths = [
    '/',
    '/v1/staff/listings',
    '/v1/public',
    '/v1/public/../staff/listings',
    '/v1/public/%2e%2e/staff/listings',
    '/v1/public/..%2Fstaff/listings',
    '/uplink-media-private/a.pdf',
    '/uplink-media-public/../uplink-media-private/a.pdf',
    '//evil.example/v1/staff/',
  ];
  for (const path of paths) assert.equal((await ask(path)).status, 404, path);
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
    assert.equal((await ask('/v1/public/leads', { method })).status, 405, method);
  }
  assert.equal((await ask('/v1/public/areas', { headers: { host: 'evil.example' } })).status, 421);
  assert.equal(seen.length, count);
});

/** A gateway in front of a storage that behaves badly. */
const gatewayTo = async (handler) => {
  const own = await freePort();
  const broken = `http://${HOST}:${await listen(createServer(handler))}`;
  const gateway = createGateway({
    host: HOST,
    port: own,
    api: broken,
    storage: broken,
    timeLimitMs: 200,
  });
  servers.push(gateway);
  await new Promise((resolve) => gateway.listen(own, HOST, resolve));
  return `http://${HOST}:${own}`;
};
const inTime = (url) => fetch(url, { signal: AbortSignal.timeout(3000) });

for (const path of ['/uplink-media-public/a.jpg', '/v1/public/areas']) {
  test(`${path}: an answer that breaks off ends for the phone too`, async () => {
    const type = path.endsWith('.jpg') ? 'image/jpeg' : 'application/json';
    const gateway = await gatewayTo((_incoming, response) => {
      response.writeHead(200, { 'content-type': type, 'content-length': 1000 });
      response.write('[1');
      setTimeout(() => response.destroy(), 20);
    });
    const ended = inTime(`${gateway}${path}`).then((answer) => answer.arrayBuffer());
    await assert.rejects(ended, (error) => error.name !== 'TimeoutError');
  });

  test(`${path}: an answer that stops half way ends in time`, async () => {
    const type = path.endsWith('.jpg') ? 'image/jpeg' : 'application/json';
    const gateway = await gatewayTo((_incoming, response) => {
      response.writeHead(200, { 'content-type': type, 'content-length': 1000 });
      response.write('[1');
    });
    const ended = inTime(`${gateway}${path}`).then((answer) => answer.arrayBuffer());
    await assert.rejects(ended, (error) => error.name !== 'TimeoutError');
  });

  test(`${path}: no answer at all is a 504`, async () => {
    const gateway = await gatewayTo(() => {});
    assert.equal((await inTime(`${gateway}${path}`)).status, 504);
  });
}

test('a phone that reads slowly still gets the whole picture', async () => {
  const size = 32 * 1024 * 1024;
  const gateway = await gatewayTo((_incoming, response) => {
    response.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': size });
    response.end(Buffer.alloc(size));
  });
  const received = await new Promise((resolve, reject) => {
    const outgoing = request(`${gateway}/uplink-media-public/a.jpg`, (answer) => {
      let length = 0;
      answer.on('error', reject);
      // Nothing is read for much longer than the servers may be silent.
      setTimeout(() => {
        answer.on('data', (chunk) => (length += chunk.length));
        answer.on('end', () => resolve(length));
      }, 700);
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
  assert.equal(received, size);
});

test('HEAD does not claim that an answer of the API is empty', async () => {
  const answer = await ask('/v1/public/areas', { method: 'HEAD' });
  assert.equal(answer.status, 200);
  assert.notEqual(answer.headers['content-length'], '0');
});

test('an API that is not up yet is a 502', async () => {
  const [own, closed] = [await freePort(), await freePort()];
  const gateway = createGateway({
    host: HOST,
    port: own,
    api: `http://${HOST}:${closed}`,
    storage,
  });
  servers.push(gateway);
  await new Promise((resolve) => gateway.listen(own, HOST, resolve));
  assert.equal((await fetch(`http://${HOST}:${own}/v1/public/areas`)).status, 502);
});

test('finds the address on the Wi-Fi and no other', () => {
  const address = (value, internal = false) => [{ family: 'IPv4', internal, address: value }];
  assert.deepEqual(
    lanAddresses({
      lo0: address('127.0.0.1', true),
      en0: [{ family: 'IPv6', internal: false, address: 'fe80::1' }, ...address('192.168.1.20')],
      en5: address('8.8.8.8'),
      utun6: address('10.8.0.2'),
      bridge100: address('192.168.64.1'),
    }),
    ['192.168.1.20'],
  );
});
