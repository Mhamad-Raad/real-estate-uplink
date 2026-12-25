import type {
  AuthGateway,
  Challenge,
  GatewaySignIn,
  GatewayTwoFactor,
  SessionInfo,
} from '../../src/modules/auth/application/ports.ts';
import { unreachableGateway } from './in-memory-auth.ts';

export const sessionInfo = (overrides: Partial<SessionInfo> = {}): SessionInfo => ({
  id: 'session-1',
  staffId: 'staff-1',
  signedInAt: new Date('2026-12-23T09:00:00Z'),
  expiresAt: new Date('2026-12-30T09:00:00Z'),
  ...overrides,
});

export const challengeFor = (staffId = 'staff-1'): Challenge => ({
  key: 'challenge-1',
  staffId,
  cookies: { header: 'uplink.two_factor=challenge-1.sig' },
});

/** Lets the event loop run, so parallel calls really overlap. */
const tick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 1);
  });

/** A gateway whose answers each test sets, and which records what it was asked. */
export const fakeGateway = () => {
  const calls: string[] = [];
  const answers = {
    signIn: { kind: 'invalid' } as GatewaySignIn,
    /** When set, sign-in fails with it instead of answering. */
    signInError: null as Error | null,
    twoFactor: { kind: 'invalid' } as GatewayTwoFactor,
    session: null as SessionInfo | null,
    challenge: challengeFor() as Challenge | null,
    reset: { kind: 'invalid' } as Awaited<ReturnType<AuthGateway['resetPassword']>>,
    passwordRight: false,
    totpRight: false,
    backupRight: false,
    confirmRight: false,
  };
  const password = <T extends object>(name: string, value: T) => {
    calls.push(name);
    return Promise.resolve(
      answers.passwordRight
        ? { kind: 'ok' as const, ...value }
        : { kind: 'wrongPassword' as const },
    );
  };
  const gateway: AuthGateway = {
    ...unreachableGateway(),
    signIn: async (input) => {
      calls.push(`signIn:${input.email}`);
      await tick();
      if (answers.signInError !== null) throw answers.signInError;
      return answers.signIn;
    },
    challengeOf: () => Promise.resolve(answers.challenge),
    endChallenge: (challenge) => {
      calls.push(`endChallenge:${challenge.key}`);
      return Promise.resolve();
    },
    verifyTwoFactor: (input) => {
      calls.push(`verify:${input.method}`);
      return Promise.resolve(answers.twoFactor);
    },
    session: () =>
      Promise.resolve(answers.session === null ? null : { session: answers.session, cookies: [] }),
    signOut: () => {
      calls.push('signOut');
      return Promise.resolve(['uplink.session_token=; Max-Age=0']);
    },
    changePassword: () => password('changePassword', { cookies: [] }),
    disableTwoFactor: () => password('disableTwoFactor', { cookies: [] }),
    newBackupCodes: () => password('newBackupCodes', { backupCodes: ['AAAAA-11111'] }),
    startTwoFactor: () => {
      calls.push('startTwoFactor');
      return Promise.resolve(
        answers.passwordRight
          ? {
              kind: 'started' as const,
              totpUri: 'otpauth://totp/Uplink:m?secret=ABC',
              backupCodes: ['AAAAA-11111'],
            }
          : { kind: 'wrongPassword' as const },
      );
    },
    confirmTwoFactor: () =>
      Promise.resolve(answers.confirmRight ? { kind: 'ok', cookies: [] } : { kind: 'invalid' }),
    checkPassword: () => Promise.resolve(answers.passwordRight),
    checkTotp: () => Promise.resolve(answers.totpRight),
    spendBackupCode: (_cookies, code) => {
      calls.push(`spendBackupCode:${code}`);
      return Promise.resolve(answers.backupRight);
    },
    startReplaceTotp: () => Promise.resolve({ totpUri: 'otpauth://totp/Uplink:m?secret=NEW' }),
    confirmReplaceTotp: () => Promise.resolve(answers.confirmRight),
    issuePasswordToken: (staffId, ttl) => {
      calls.push(`token:${staffId}:${String(ttl)}`);
      return Promise.resolve('t'.repeat(43));
    },
    resetPassword: () => Promise.resolve(answers.reset),
  };
  return { gateway, answers, calls };
};
