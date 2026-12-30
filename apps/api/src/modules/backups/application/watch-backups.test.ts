import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../../tests/support/logger.ts';
import type { MailMessage } from '../../../shared/kernel/mailer.ts';
import type { BackupProblem } from '../domain/backup-health.ts';
import type { AlertRecipient } from './ports.ts';
import { createWatchBackups } from './watch-backups.ts';

const OWNERS: readonly AlertRecipient[] = [
  { email: 'one@example.com', locale: 'ckb' },
  { email: 'two@example.com', locale: 'en' },
];

const setUp = (recipients = OWNERS) => {
  const state = {
    now: new Date('2026-12-30T12:00:00Z'),
    problems: [] as BackupProblem[],
    lastGoodAt: new Date('2026-12-29T00:35:00Z') as Date | null,
    refused: new Set<string>(),
  };
  const sent: MailMessage[] = [];
  const { logger, lines } = memoryLogger();
  const watch = createWatchBackups({
    checkBackups: () => Promise.resolve({ problems: state.problems, lastGoodAt: state.lastGoodAt }),
    recipients: () => Promise.resolve(recipients),
    mailer: {
      send: (message) => {
        if (state.refused.has(message.to)) return Promise.reject(new Error('mail is down'));
        sent.push(message);
        return Promise.resolve();
      },
    },
    clock: { now: () => state.now },
    logger,
    server: 'admin.example.com',
  });
  const later = (hours: number) => {
    state.now = new Date(state.now.getTime() + hours * 3_600_000);
  };
  return { state, sent, lines, watch, later };
};

describe('watchBackups', () => {
  it('sends nothing while backups are fine', async () => {
    const { watch, sent } = setUp();
    await watch();
    expect(sent).toEqual([]);
  });

  it('tells every owner once, in their language, with the server and the last good backup', async () => {
    const { state, watch, sent } = setUp();
    state.problems = ['failed', 'changesNotSaved'];
    await watch();
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['one@example.com', 'two@example.com']);
    expect(sent[0]?.text).toMatch(/[\u0600-\u06ff]/);
    expect(sent[1]?.subject).toBe('Backup problem on Uplink');
    expect(sent[1]?.text).toContain('admin.example.com');
    expect(sent[1]?.text).toContain('29 December 2026');
    expect(sent[1]?.text).toContain('The last backup failed.');
    expect(sent[1]?.text).toContain('are not being saved');
    expect(sent[1]?.text).not.toContain('{{');
  });

  it('says so when there is no good backup at all', async () => {
    const { state, watch, sent } = setUp();
    state.problems = ['late'];
    state.lastGoodAt = null;
    await watch();
    expect(sent[1]?.text).toContain('No good backup yet.');
  });

  it('writes again for a new problem, not for one less', async () => {
    const { state, watch, sent } = setUp();
    state.problems = ['failed'];
    await watch();
    state.problems = ['failed', 'late'];
    await watch();
    expect(sent).toHaveLength(4);
    state.problems = ['late'];
    await watch();
    expect(sent).toHaveLength(4);
  });

  it('repeats once a day while it lasts, and says when it is over', async () => {
    const { state, watch, sent, later } = setUp();
    state.problems = ['late'];
    await watch();
    later(23);
    await watch();
    expect(sent).toHaveLength(2);
    later(1);
    await watch();
    expect(sent).toHaveLength(4);
    state.problems = [];
    await watch();
    await watch();
    expect(sent).toHaveLength(6);
    expect(sent[5]?.subject).toBe('Backups on Uplink work again');
  });

  it('tries again on the next round when no email went out', async () => {
    const { state, watch, sent } = setUp();
    state.problems = ['late'];
    state.refused = new Set(OWNERS.map((owner) => owner.email));
    await expect(watch()).rejects.toThrow('No backup alert could be sent');
    state.refused.clear();
    await watch();
    expect(sent).toHaveLength(2);
  });

  it('keeps trying the owner whose email failed, without writing to the others again', async () => {
    const { state, watch, sent, lines } = setUp();
    state.problems = ['late'];
    state.refused = new Set(['one@example.com']);
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['two@example.com']);
    expect(JSON.stringify(lines)).toContain('mail is down');
    expect(JSON.stringify(lines)).not.toContain('one@example.com');
    state.refused.clear();
    await watch();
    expect(sent.map((mail) => mail.to)).toEqual(['two@example.com', 'one@example.com']);
  });

  it('forgets someone who is no longer an owner, and writes only to the others', async () => {
    const owners = [...OWNERS];
    const { state, watch, sent } = setUp(owners);
    state.problems = ['late'];
    await watch();
    const [gone] = owners.splice(0, 1);
    state.problems = [];
    await watch();
    expect(sent.slice(2).map((mail) => mail.to)).toEqual(['two@example.com']);
    // Back later, with a problem that is new to them.
    if (gone !== undefined) owners.push(gone);
    state.problems = ['late'];
    await watch();
    expect(sent.slice(3).map((mail) => mail.to)).toEqual(['two@example.com', 'one@example.com']);
  });

  it('fails loudly when there is no owner to tell', async () => {
    const { state, watch } = setUp([]);
    state.problems = ['late'];
    await expect(watch()).rejects.toThrow('no active owner');
  });
});
