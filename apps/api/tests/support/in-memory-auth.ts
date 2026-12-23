import type {
  AttemptStore,
  AuthGateway,
  OneUseMarks,
  SessionInfo,
  StaffRepository,
} from '../../src/modules/auth/application/ports.ts';
import type { Pause } from '../../src/modules/auth/domain/pause-policy.ts';
import type { StaffAccount } from '../../src/modules/auth/domain/staff-account.ts';
import type { Background } from '../../src/shared/kernel/background.ts';
import type { Clock } from '../../src/shared/kernel/clock.ts';
import type { MailMessage } from '../../src/shared/kernel/mailer.ts';
import { windowOf } from '../../src/shared/kernel/rate-limit.ts';

export const staffAccount = (overrides: Partial<StaffAccount> = {}): StaffAccount => ({
  id: 'staff-1',
  name: 'Sample Member',
  email: 'member@example.com',
  role: 'agent',
  locale: 'ckb',
  isActive: true,
  twoFactorEnabled: false,
  version: 1,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  isSample: false,
  ...overrides,
});

/** Staff and sessions in memory. */
export class InMemoryStaff implements StaffRepository {
  readonly rows = new Map<string, StaffAccount>();
  readonly sessions = new Map<string, SessionInfo>();
  locks = 0;

  add(staff: StaffAccount) {
    this.rows.set(staff.id, staff);
    return staff;
  }

  readonly findById = (id: string) => Promise.resolve(this.rows.get(id) ?? null);
  readonly findByEmail = (email: string) =>
    Promise.resolve([...this.rows.values()].find((row) => row.email === email) ?? null);
  readonly create: StaffRepository['create'] = (input) => {
    if ([...this.rows.values()].some((row) => row.email === input.email)) {
      return Promise.resolve(null);
    }
    const id = `staff-${String(this.rows.size + 1)}`;
    return Promise.resolve(this.add(staffAccount({ ...input, id })));
  };
  readonly update: StaffRepository['update'] = (id, version, change) => {
    const row = this.rows.get(id);
    if (row?.version !== version) return Promise.resolve(null);
    return Promise.resolve(this.add({ ...row, ...change, version: version + 1 }));
  };
  readonly endedLinks: string[] = [];

  private owners() {
    return [...this.rows.values()].filter((row) => row.role === 'owner' && !row.isSample);
  }

  readonly countActiveOwners = () =>
    Promise.resolve(this.owners().filter((row) => row.isActive).length);
  readonly countOwners = () => Promise.resolve(this.owners().length);
  readonly listActiveOwners = () => Promise.resolve(this.owners().filter((row) => row.isActive));
  readonly endLinks = (staffId: string) => {
    this.endedLinks.push(staffId);
    return Promise.resolve();
  };
  readonly lockOwners = () => {
    this.locks += 1;
    return Promise.resolve();
  };
  readonly endSessions = (staffId: string) => {
    for (const [key, session] of this.sessions) {
      if (session.staffId === staffId) this.sessions.delete(key);
    }
    return Promise.resolve();
  };
  readonly endSession = (sessionId: string) => {
    for (const [key, session] of this.sessions) {
      if (session.id === sessionId) this.sessions.delete(key);
    }
    return Promise.resolve();
  };
}

/** Attempt counts per rule, subject and window, and pauses; each call is atomic, as in Postgres. */
export const inMemoryAttempts = (clock: Clock): AttemptStore & { pauses: Map<string, Pause> } => {
  const counts = new Map<string, number>();
  const pauses = new Map<string, Pause>();
  const windowKey = (rule: { name: string; windowSeconds: number }, subject: string) =>
    `${rule.name}:${subject}:${String(windowOf(clock.now(), rule.windowSeconds).start.getTime())}`;
  const subjectKey = (rule: { name: string }, subject: string) => `${rule.name}:${subject}`;
  return {
    pauses,
    pauseOf: (rule, subject) => Promise.resolve(pauses.get(subjectKey(rule, subject)) ?? null),
    hit: (rule, subject) => {
      const next = (counts.get(windowKey(rule, subject)) ?? 0) + 1;
      counts.set(windowKey(rule, subject), next);
      return Promise.resolve(next);
    },
    refund: (rule, subject) => {
      const key = windowKey(rule, subject);
      counts.set(key, Math.max(0, (counts.get(key) ?? 0) - 1));
      return Promise.resolve();
    },
    savePause: (rule, subject, pause) => {
      pauses.set(subjectKey(rule, subject), pause);
      return Promise.resolve();
    },
    clear: (rule, subject) => {
      pauses.delete(subjectKey(rule, subject));
      for (const key of counts.keys()) {
        if (key.startsWith(`${subjectKey(rule, subject)}:`)) counts.delete(key);
      }
      return Promise.resolve();
    },
  };
};

export const inMemoryMarks = (clock: Clock): OneUseMarks => {
  const until = new Map<string, number>();
  return {
    take: (key, seconds) => {
      const live = (until.get(key) ?? 0) > clock.now().getTime();
      if (!live) until.set(key, clock.now().getTime() + seconds * 1000);
      return Promise.resolve(!live);
    },
  };
};

/** Runs background work only when a test asks, so it can check what happens after the answer. */
export const manualBackground = () => {
  const queued: (() => Promise<void>)[] = [];
  const background: Background = {
    run: (_name, work) => {
      queued.push(work);
    },
  };
  const flush = async () => {
    while (queued.length > 0) await queued.shift()?.();
  };
  return { background, flush, queued };
};

export const memoryMailer = () => {
  const sent: MailMessage[] = [];
  return {
    sent,
    mailer: {
      send: (message: MailMessage) => {
        sent.push(message);
        return Promise.resolve();
      },
    },
  };
};

/** A gateway that fails every call: for tests that must not reach sign-in at all. */
export const unreachableGateway = (): AuthGateway => {
  const fail = () => Promise.reject(new Error('The gateway was not expected to be called'));
  return {
    signIn: fail,
    challengeOf: () => Promise.resolve(null),
    verifyTwoFactor: fail,
    session: () => Promise.resolve(null),
    signOut: () => Promise.resolve([]),
    startTwoFactor: fail,
    confirmTwoFactor: fail,
    disableTwoFactor: fail,
    changePassword: fail,
    checkTotp: fail,
    checkPassword: fail,
    newBackupCodes: fail,
    startReplaceTotp: fail,
    confirmReplaceTotp: fail,
    issuePasswordToken: fail,
    resetPassword: fail,
  };
};

export const fixedClock = (at = new Date('2026-12-23T10:00:00Z')) => {
  let now = at;
  return {
    now: () => now,
    advance: (seconds: number) => {
      now = new Date(now.getTime() + seconds * 1000);
    },
  };
};
