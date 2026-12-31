import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../infra/staging/backup.sh', import.meta.url));

// Stands in for `docker`: writes down each call and what it was sent, and fails when told to.
const FAKE_DOCKER = `#!/bin/sh
printf '%s\\n' "$*" >> "$CALLS"
case "$*" in
  *pgbackrest*) exit "$BACKUP_EXIT" ;;
  *psql*) cat >> "$CALLS"; exit "$RECORD_EXIT" ;;
esac
`;

const run = ({ backup = 0, record = 0 } = {}) => {
  const folder = mkdtempSync(join(tmpdir(), 'staging-backup-'));
  try {
    writeFileSync(join(folder, 'docker'), FAKE_DOCKER);
    chmodSync(join(folder, 'docker'), 0o755);
    const result = spawnSync('sh', [script], {
      encoding: 'utf8',
      env: {
        PATH: `${folder}${delimiter}${process.env.PATH ?? ''}`,
        CALLS: join(folder, 'calls'),
        BACKUP_EXIT: String(backup),
        RECORD_EXIT: String(record),
      },
    });
    return { ...result, calls: readFileSync(join(folder, 'calls'), 'utf8') };
  } finally {
    rmSync(folder, { recursive: true });
  }
};

test('a good backup is written down as good', () => {
  const { status, calls } = run();
  assert.equal(status, 0);
  assert.match(calls, /pgbackrest --stanza=uplink --type=full backup/);
  assert.match(calls, /succeeded=true/);
  assert.match(calls, /insert into backup_runs/);
});

test('a failed backup is written down as failed, and the script fails', () => {
  const { status, calls, stderr } = run({ backup: 57 });
  assert.equal(status, 1);
  assert.match(calls, /succeeded=false/);
  assert.match(stderr, /backup failed/i);
});

test('a result that cannot be written down fails the script', () => {
  const { status, stderr } = run({ record: 2 });
  assert.equal(status, 1);
  assert.match(stderr, /could not be written down/);
});

test('a run that finds another one busy writes nothing down', () => {
  const { status, calls, stderr } = run({ backup: 50 });
  assert.equal(status, 50);
  assert.doesNotMatch(calls, /psql/);
  assert.match(stderr, /already running/);
});
