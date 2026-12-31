import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../../tests/support/logger.ts';
import type { MailMessage } from '../../../shared/kernel/mailer.ts';
import { type BackupFacts, NOTHING_SEEN, type WatchState } from '../domain/backup-watch.ts';
import type { AlertRecipient, WatchStore } from './ports.ts';
import { createWatchBackups } from './watch-backups.ts';

const OWNERS: readonly AlertRecipient[] = [
  { id: 'one', email: 'one@example.com', locale: 'ckb' },
  { id: 'two', email: 'two@example.com', locale: 'en' },
];
const GOOD: BackupFacts = {
  lastGood: {
    startedAt: new Date('2026-12-30T00:30:00Z'),
    finishedAt: new Date('2026-12-30T00:35:00Z'),
  },
  didNewestFail: false,
  wal: { isOn: true, lastArchivedAt: new Date('2026-12-30T11:59:00Z'), lastFailedAt: null },
};
const FAILED: BackupFacts = { ...GOOD, didNewestFail: true };

const memoryStore = (): WatchStore => {
  let state: WatchState = NOTHING_SEEN;
  return {
    read: () => Promise.resolve(state),
    update: (change) => {
      const done = change(state);
      state = done.state;
      return Promise.resolve(done.result);
    },
  };
};

const setUp = (recipients = OWNERS) => {
  const world = { facts: GOOD, time: new Date('2026-12-30T12:00:00Z').getTime() };
  const refused = new Set<string>();
  const sent: MailMessage[] = [];
  const { logger, lines } = memoryLogger();
  const store = memoryStore();
  const startWorker = () =>
    createWatchBackups({
      records: { read: () => Promise.resolve(world.facts) },
      store,
      recipients: () => Promise.resolve(recipients),
      mailer: {
        send: (message) => {
          if (refused.has(message.to)) return Promise.reject(new Error('mail is down'));
          sent.push(message);
          return Promise.resolve();
        },
      },
      clock: { now: () => new Date(world.time) },
      logger,
      server: 'admin.example.com',
    });
  const later = (minutes: number) => {
    world.time += minutes * 60_000;
  };
  return { world, refused, sent, lines, startWorker, later };
};

describe('watchBackups', () => {
  it('sends nothing while backups are fine', async () => {
    const { startWorker, sent } = setUp();
    await startWorker()();
    expect(sent).toEqual([]);
  });

  it('tells every owner once, in their language, with the server and the last good backup', async () => {
    const { world, startWorker, later, sent } = setUp();
    const watch = startWorker();
    world.facts = FAILED;
    await watch();
    later(1);
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['one@example.com', 'two@example.com']);
    expect(sent[0]?.text).toMatch(/[\u0600-\u06ff]/);
    expect(sent[1]?.subject).toBe('Backup problem on Uplink');
    expect(sent[1]?.text).toContain('admin.example.com');
    expect(sent[1]?.text).toContain('30 December 2026');
    expect(sent[1]?.text).toContain('The last backup failed.');
    expect(sent[1]?.text).not.toContain('{{');
  });

  it('says so when there is no good backup at all', async () => {
    const { world, startWorker, sent } = setUp();
    world.facts = { ...GOOD, lastGood: null };
    await startWorker()();
    expect(sent[1]?.text).toContain('No good backup yet.');
  });

  it('says that it is over after a restart, and does not repeat the alert', async () => {
    const { world, startWorker, later, sent } = setUp();
    world.facts = FAILED;
    await startWorker()();
    later(1);
    const restarted = startWorker();
    await restarted();
    expect(sent).toHaveLength(2);
    world.facts = GOOD;
    later(1);
    await restarted();
    expect(sent).toHaveLength(4);
    expect(sent[3]?.subject).toBe('Backups on Uplink work again');
  });

  it('sends each email once with two workers', async () => {
    const { world, startWorker, sent } = setUp();
    world.facts = FAILED;
    await Promise.all([startWorker()(), startWorker()()]);
    expect(sent).toHaveLength(2);
  });

  it('tries a failed email again later, and logs why without the address', async () => {
    const { world, refused, startWorker, later, sent, lines } = setUp();
    const watch = startWorker();
    world.facts = FAILED;
    refused.add('one@example.com');
    await watch();
    refused.clear();
    later(1);
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['two@example.com']);
    later(4);
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['two@example.com', 'one@example.com']);
    expect(JSON.stringify(lines)).toContain('mail is down');
    expect(JSON.stringify(lines)).not.toContain('one@example.com');
  });

  it('alerts about a failed backup after one look with a clock 30 days ahead', async () => {
    const { world, startWorker, later, sent } = setUp();
    const watch = startWorker();
    const month = 30 * 24 * 60;
    later(month);
    world.facts = GOOD;
    await watch();
    later(-month);
    await watch();
    const before = sent.length;
    world.facts = FAILED;
    later(1);
    await watch();
    expect(sent.slice(before).map((mail) => mail.to)).toEqual([
      'one@example.com',
      'two@example.com',
    ]);
    expect(sent[before + 1]?.text).toContain('The last backup failed.');
  });

  it('fails loudly when there is no owner to tell', async () => {
    const { world, startWorker } = setUp([]);
    world.facts = FAILED;
    await expect(startWorker()()).rejects.toThrow('no active owner');
  });
});
