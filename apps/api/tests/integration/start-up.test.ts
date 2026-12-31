import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The real entry points, started as on the server. The database address leads nowhere: what is
// tested is what each one says before it needs a database.
const root = fileURLToPath(new URL('../../', import.meta.url));
const OWNER_LOGIN = 'postgres://owner:owner-password@127.0.0.1:1/uplink';
const production = {
  PATH: process.env.PATH ?? '',
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://api:api-password@127.0.0.1:1/uplink',
  AUTH_SECRET: randomBytes(48).toString('base64'),
  TRUST_PROXY: '1',
  DASHBOARD_ORIGIN: 'https://admin.example.com',
  SMTP_URL: 'smtp://127.0.0.1:1',
  MAIL_FROM: 'Uplink <team@example.com>',
  S3_ENDPOINT: 'https://storage.example.com',
  S3_REGION: 'auto',
  S3_ACCESS_KEY_ID: 'key-id',
  S3_SECRET_ACCESS_KEY: 'key-secret',
  MEDIA_PUBLIC_BUCKET: 'media-public',
  MEDIA_PRIVATE_BUCKET: 'media-private',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
  DATABASE_MIGRATION_URL: OWNER_LOGIN,
};

const start = (file: string, ...args: string[]) => {
  const result = spawnSync(process.execPath, [`src/${file}`, ...args], {
    cwd: root,
    env: production,
    encoding: 'utf8',
    timeout: 25_000,
  });
  return { status: result.status, output: result.stdout + result.stderr };
};

describe('starting in production with the owner login set', () => {
  it.each(['main.ts', 'worker.ts'])('%s refuses, naming the setting only', (file) => {
    const { status, output } = start(file);
    expect(status).toBe(1);
    expect(output).toContain('DATABASE_MIGRATION_URL: must not be set in production');
    expect(output).not.toContain('owner-password');
  });

  it('the first-owner script still runs: it is the one that needs that login', () => {
    const { status, output } = start(
      'bootstrap-owner.ts',
      '--name=First Owner',
      '--email=owner@example.com',
    );
    // It got past the settings and failed on the database, which is not there.
    expect(status).toBe(1);
    expect(output).toContain('ECONNREFUSED');
    expect(output).not.toContain('Bad environment');
    expect(output).not.toContain('owner-password');
  });
});
