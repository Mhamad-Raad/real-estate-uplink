import type {
  AuthGateway,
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

/** A gateway whose answers each test sets, and which records what it was asked. */
export const fakeGateway = () => {
  const calls: string[] = [];
  const answers = {
    signIn: { kind: 'invalid' } as GatewaySignIn,
    twoFactor: { kind: 'invalid' } as GatewayTwoFactor,
    session: null as SessionInfo | null,
    challenge: 'challenge-1' as string | null,
    reset: { kind: 'invalid' } as Awaited<ReturnType<AuthGateway['resetPassword']>>,
  };
  const gateway: AuthGateway = {
    ...unreachableGateway(),
    signIn: (input) => {
      calls.push(`signIn:${input.email}`);
      return Promise.resolve(answers.signIn);
    },
    challengeOf: () => answers.challenge,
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
    issuePasswordToken: (staffId, ttl) => {
      calls.push(`token:${staffId}:${String(ttl)}`);
      return Promise.resolve('t'.repeat(43));
    },
    resetPassword: () => Promise.resolve(answers.reset),
  };
  return { gateway, answers, calls };
};
