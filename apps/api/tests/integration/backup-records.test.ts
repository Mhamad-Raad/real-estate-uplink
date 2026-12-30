import { backupRuns, createDatabase, staff } from '@uplink/db';
import { createScratchDatabase } from '@uplink/db/testing';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { wireBackupWatch } from '../../src/backup-wiring.ts';
import { createDrizzleBackupRecords } from '../../src/modules/backups/infrastructure/drizzle-backup-records.ts';
import type { MailMessage } from '../../src/shared/kernel/mailer.ts';
import { memoryLogger } from '../support/logger.ts';

const connect = (url: string) =>
  createDatabase({
    url,
    maxConnections: 2,
    applicationName: 'uplink-backups-test',
    onConnectionError: () => undefined,
  });

let owner: ReturnType<typeof connect>;
let api: ReturnType<typeof connect>;

beforeAll(async () => {
  const urls = await createScratchDatabase(inject('ownerUrl'), 'uplink_backups');
  owner = connect(urls.ownerUrl);
  api = connect(urls.appUrl);
});
afterAll(async () => {
  await api.close();
  await owner.close();
});

describe('the backup records on PostgreSQL, read with the API login', () => {
  it('knows of no backup at first, and that this server archives nothing', async () => {
    expect(await createDrizzleBackupRecords(api.db).read()).toEqual({
      lastGoodAt: null,
      lastFailedAt: null,
      wal: { isOn: false, lastArchivedAt: null, lastFailedAt: null },
    });
  });

  it('finds the newest good and the newest failed run', async () => {
    const at = (day: number) => new Date(Date.UTC(2026, 11, day, 0, 35));
    await owner.db.insert(backupRuns).values(
      [
        { day: 26, succeeded: true },
        { day: 27, succeeded: false },
        { day: 28, succeeded: true },
        { day: 29, succeeded: false },
      ].map(({ day, succeeded }) => ({ startedAt: at(day), finishedAt: at(day), succeeded })),
    );
    expect(await createDrizzleBackupRecords(api.db).read()).toMatchObject({
      lastGoodAt: at(28),
      lastFailedAt: at(29),
    });
  });

  it('writes to the active owners only, never to sample staff', async () => {
    const person = { name: 'Test', role: 'owner', locale: 'en' } as const;
    await owner.db.insert(staff).values([
      { ...person, email: 'owner@example.com' },
      { ...person, email: 'off@example.com', banned: true },
      { ...person, email: 'sample@example.com', isSample: true },
      { ...person, email: 'agent@example.com', role: 'agent' },
    ]);
    const sent: MailMessage[] = [];
    const watch = wireBackupWatch({
      db: api.db,
      env: { DASHBOARD_ORIGIN: 'https://admin.example.com' },
      mailer: { send: (message) => Promise.resolve(void sent.push(message)) },
      clock: { now: () => new Date(Date.UTC(2026, 11, 29, 1)) },
      logger: memoryLogger().logger,
    });
    await watch();
    expect(sent.map((message) => message.to)).toEqual(['owner@example.com']);
    expect(sent[0]?.text).toContain('Server: admin.example.com');
  });
});
