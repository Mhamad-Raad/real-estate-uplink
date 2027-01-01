import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isLocalDocker, remoteSettings } from './demo/check-settings.mjs';

const LOCAL = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://a:b@127.0.0.1:55432/uplink',
  DATABASE_MIGRATION_URL: 'postgres://a:b@localhost:55432/uplink',
  S3_ENDPOINT: 'http://127.0.0.1:59000',
  MEDIA_PUBLIC_ORIGIN: 'http://127.0.0.1:59000/uplink-media-public',
  SMTP_URL: 'smtp://127.0.0.1:51025',
};

test('takes settings of this computer, and ones that are not there', () => {
  assert.deepEqual(remoteSettings(LOCAL), []);
  assert.deepEqual(remoteSettings({}), []);
  assert.deepEqual(remoteSettings({ DATABASE_URL: '', NODE_ENV: '' }), []);
});

for (const [name, value] of [
  ['NODE_ENV', 'production'],
  ['DATABASE_URL', 'postgres://a:secret@db.example.com/uplink'],
  ['DATABASE_URL', 'postgres://a:secret@127.0.0.1/uplink?host=db.example.com'],
  ['DATABASE_URL', 'postgres://a:secret@127.0.0.1/uplink?hostaddr=203.0.113.9'],
  ['DATABASE_URL', 'secret'],
  ['DATABASE_MIGRATION_URL', 'postgres://a:secret@db.example.com/uplink'],
  ['DATABASE_MIGRATION_URL', 'postgres://a:secret@127.0.0.1.example.com/uplink'],
  // A tunnel to a real server ends on this computer, on another port.
  ['DATABASE_URL', 'postgres://a:secret@127.0.0.1:5433/uplink'],
  ['DATABASE_URL', 'postgres://a:secret@127.0.0.1/uplink'],
  ['DATABASE_URL', 'postgres://a:secret@127.0.0.1:55432/uplink?port=5433'],
  ['S3_ENDPOINT', 'http://127.0.0.1:9000'],
  ['SMTP_URL', 'smtp://127.0.0.1:25'],
  ['S3_ENDPOINT', 'https://secret.r2.example.com'],
  ['MEDIA_PUBLIC_ORIGIN', 'https://media.example.com'],
  ['SMTP_URL', 'smtps://a:secret@smtp.example.com'],
]) {
  test(`names ${name} when it is ${value}`, () => {
    assert.deepEqual(remoteSettings({ ...LOCAL, [name]: value }), [name]);
  });
}

test('takes the ports the local services were given', () => {
  const ports = { UPLINK_DB_PORT: '6001', UPLINK_S3_PORT: '6002', UPLINK_SMTP_PORT: '6003' };
  const moved = {
    ...ports,
    DATABASE_URL: 'postgres://a:b@127.0.0.1:6001/uplink',
    S3_ENDPOINT: 'http://127.0.0.1:6002',
    SMTP_URL: 'smtp://127.0.0.1:6003',
  };
  assert.deepEqual(remoteSettings(moved), []);
  assert.deepEqual(remoteSettings({ ...LOCAL, UPLINK_DB_PORT: '6001' }), [
    'DATABASE_URL',
    'DATABASE_MIGRATION_URL',
  ]);
});

test('knows a Docker on another computer', () => {
  for (const host of ['unix:///var/run/docker.sock', 'npipe:////./pipe/docker_engine']) {
    assert.equal(isLocalDocker(host), true, host);
  }
  for (const host of [
    'ssh://me@db.example.com',
    'tcp://203.0.113.9:2376',
    'tcp://127.0.0.1:2375',
    '',
  ]) {
    assert.equal(isLocalDocker(host), false, host);
  }
});

const script = fileURLToPath(new URL('./demo/check-settings.mjs', import.meta.url));

/** Runs the check as the demo does, on a settings file of its own. */
const checkFile = (text, env = {}) => {
  const folder = mkdtempSync(join(tmpdir(), 'uplink-demo-settings-'));
  try {
    const file = join(folder, 'settings');
    writeFileSync(file, text);
    return spawnSync(process.execPath, [`--env-file-if-exists=${file}`, script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, ...env },
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
};

test('reads the settings file as the servers do, and never prints a value', () => {
  const remote = 'DATABASE_MIGRATION_URL=postgres://a:secret@db.example.com/uplink\n';
  const refused = checkFile(remote);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /DATABASE_MIGRATION_URL/);
  assert.doesNotMatch(refused.stdout + refused.stderr, /secret|example/);
  // The environment wins over the file, for the servers too.
  assert.equal(checkFile(remote, LOCAL).status, 0);
  assert.equal(checkFile('NODE_ENV=production\n').status, 1);
});

test('the demo starts nothing when a setting leads elsewhere', () => {
  const demo = fileURLToPath(new URL('./demo.mjs', import.meta.url));
  assert.throws(
    () =>
      execFileSync(process.execPath, [demo], {
        encoding: 'utf8',
        stdio: 'pipe',
        // No PATH: were anything started, it would fail in another way.
        env: { ...LOCAL, DATABASE_URL: 'postgres://a:secret@db.example.com/uplink' },
      }),
    (error) =>
      error.status === 1 && /DATABASE_URL/.test(error.stderr) && !/secret/.test(error.stderr),
  );
});
