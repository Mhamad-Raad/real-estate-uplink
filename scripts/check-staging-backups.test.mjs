import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-staging-backups.sh', import.meta.url));

const ANSWERS = {
  '/fine/health/backups': [200, '{"status":"ok"}'],
  '/problem/health/backups': [503, '{"status":"problem"}'],
  '/moved/health/backups': [302, ''],
  '/page/health/backups': [200, '<html>ok</html>'],
  '/other/health/backups': [200, '{"status":"problem"}'],
  '/text/health/backups': [200, '"ok"'],
  '/empty/health/backups': [200, ''],
};
const server = createServer((request, response) => {
  const [status, body] = ANSWERS[request.url] ?? [404, ''];
  response.writeHead(status, status === 302 ? { Location: '/fine/health/backups' } : {});
  response.end(body);
});
let folder = '';

// The real curl, sent to the local server above: it has no certificate, so the stand-in only
// turns https into http.
const FAKE_CURL = `#!/bin/sh
for word in "$@"; do
  shift
  case "$word" in
    =https) word='=http' ;;
    https://staging.test*) word="http://127.0.0.1:$PORT\${word#https://staging.test}" ;;
  esac
  set -- "$@" "$word"
done
PATH="$REAL_PATH" exec curl "$@"
`;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  folder = mkdtempSync(join(tmpdir(), 'check-backups-'));
  writeFileSync(join(folder, 'curl'), FAKE_CURL);
  chmodSync(join(folder, 'curl'), 0o755);
});
after(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

const check = (origin) =>
  new Promise((resolve) => {
    const path = process.env.PATH ?? '';
    const child = spawn('sh', [script], {
      env: {
        PATH: `${folder}${delimiter}${path}`,
        REAL_PATH: path,
        PORT: String(server.address().port),
        ORIGIN: origin,
        RETRIES: '0',
      },
    });
    child.on('close', resolve);
  });

test('passes when our API says that backups are fine', async () => {
  assert.equal(await check('https://staging.test/fine'), 0);
});

for (const answer of ['problem', 'moved', 'page', 'other', 'text', 'empty', 'missing']) {
  test(`fails on this answer: ${answer}`, async () => {
    assert.equal(await check(`https://staging.test/${answer}`), 1);
  });
}

test('fails on an address without https', async () => {
  assert.equal(await check('http://staging.test/fine'), 1);
  assert.equal(await check('staging.test/fine'), 1);
});
