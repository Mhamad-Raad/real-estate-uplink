import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import {
  createChangePassword,
  createConfirmPasswordReset,
  createRequestPasswordReset,
} from '../../src/modules/auth/application/passwords.ts';
import type {
  AuthGateway,
  FailureCounter,
  SessionInfo,
  StaffRepository,
} from '../../src/modules/auth/application/ports.ts';
import { createSignIn, createVerifyTwoFactor } from '../../src/modules/auth/application/sign-in.ts';
import {
  createResolveSession,
  createSignOut,
} from '../../src/modules/auth/application/staff-session.ts';
import {
  createBootstrapOwner,
  createInviteStaff,
  createUpdateStaff,
} from '../../src/modules/auth/application/team.ts';
import {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from '../../src/modules/auth/application/two-factor.ts';
import type { AuthUseCases } from '../../src/modules/auth/application/use-cases.ts';
import type { StaffAccount } from '../../src/modules/auth/domain/staff-account.ts';
import type { Background } from '../../src/shared/kernel/background.ts';
import type { Clock } from '../../src/shared/kernel/clock.ts';
import type { MailMessage } from '../../src/shared/kernel/mailer.ts';
import { createRateLimiter, windowOf } from '../../src/shared/kernel/rate-limit.ts';
import { InMemoryAuditLog } from './in-memory-audit-log.ts';
import { inMemoryTransactions } from './in-memory-transactions.ts';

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
  readonly countActiveOwners = () =>
    Promise.resolve(
      [...this.rows.values()].filter((row) => row.role === 'owner' && row.isActive).length,
    );
  readonly countOwners = () =>
    Promise.resolve([...this.rows.values()].filter((row) => row.role === 'owner').length);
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

/** Failure counts per rule, subject and window. */
export const inMemoryFailures = (
  clock: Clock,
): FailureCounter & { counts: Map<string, number> } => {
  const counts = new Map<string, number>();
  const keyOf = (rule: { name: string; windowSeconds: number }, subject: string) =>
    `${rule.name}:${subject}:${String(windowOf(clock.now(), rule.windowSeconds).start.getTime())}`;
  return {
    counts,
    count: (rule, subject) => Promise.resolve(counts.get(keyOf(rule, subject)) ?? 0),
    record: (rule, subject) => {
      const next = (counts.get(keyOf(rule, subject)) ?? 0) + 1;
      counts.set(keyOf(rule, subject), next);
      return Promise.resolve(next);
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
    challengeOf: () => null,
    verifyTwoFactor: fail,
    session: () => Promise.resolve(null),
    signOut: () => Promise.resolve([]),
    startTwoFactor: fail,
    confirmTwoFactor: fail,
    disableTwoFactor: fail,
    changePassword: fail,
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

/** Every auth use case on in-memory adapters, with the given gateway. */
export const inMemoryAuth = (gateway: AuthGateway = unreachableGateway()) => {
  const clock = fixedClock();
  const staff = new InMemoryStaff();
  const log = new InMemoryAuditLog();
  const audit = createAuditTrail(log, clock);
  const failures = inMemoryFailures(clock);
  const hits = new Map<string, number>();
  const limiter = createRateLimiter(
    {
      hit: (key) => {
        hits.set(key, (hits.get(key) ?? 0) + 1);
        return Promise.resolve(hits.get(key) ?? 0);
      },
    },
    clock,
  );
  const mail = memoryMailer();
  const jobs = manualBackground();
  const { transactions } = inMemoryTransactions();
  const links = { passwordPage: (token: string) => `https://admin.example.com/p#token=${token}` };
  const base = { gateway, staff, audit, clock, mailer: mail.mailer, background: jobs.background };
  const signIn = { ...base, failures };
  const passwords = { ...base, limiter, links };
  const team = { ...base, transactions, links };
  const useCases: AuthUseCases = {
    signIn: createSignIn(signIn),
    verifyTwoFactor: createVerifyTwoFactor(signIn),
    resolveSession: createResolveSession(base),
    signOut: createSignOut(base),
    startTwoFactor: createStartTwoFactor(signIn),
    confirmTwoFactor: createConfirmTwoFactor(signIn),
    disableTwoFactor: createDisableTwoFactor(signIn),
    changePassword: createChangePassword(passwords),
    requestPasswordReset: createRequestPasswordReset(passwords),
    confirmPasswordReset: createConfirmPasswordReset(passwords),
    inviteStaff: createInviteStaff(team),
    updateStaff: createUpdateStaff(team),
  };
  return {
    useCases,
    bootstrapOwner: createBootstrapOwner(team),
    staff,
    log,
    failures,
    limiter,
    clock,
    mail,
    jobs,
  };
};
