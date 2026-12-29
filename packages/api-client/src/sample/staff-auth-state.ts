import type { StaffRole, StaffSession, TwoFactorVerifyRequest } from '@uplink/contracts';
import { sampleId } from '@uplink/contracts/samples';
import type { CallOptions } from '../port.ts';
import { sampleError } from './store.ts';

/** The sample sign-in: no real account behind it, and the limits the API has (PLAN §10). */
export const SAMPLE_STAFF_AUTH = {
  /** Has two-factor on: the password, then the code. */
  email: 'team.sample@example.com',
  /** An owner who has not turned two-factor on yet: the password, then the setup. */
  setupEmail: 'setup.sample@example.com',
  password: 'sample-password',
  code: '123456',
  backupCode: 'SAMPL-00001',
  /** Works once, from the set-password page (`/login/password#token=…`). */
  resetToken: 'sample-reset-token-0000000000000000',
} as const;

export const SAMPLE_STAFF_AUTH_RULES = {
  passwordTries: 5,
  pauseSeconds: 15 * 60,
  codeTries: 5,
  codeSeconds: 5 * 60,
} as const;

const SESSION_SECONDS = 7 * 24 * 60 * 60;
export const SAMPLE_TOTP_KEY = 'JBSWY3DPEHPK3PXP';

export type SampleMember = {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  password: string;
  hasTotp: boolean;
  backupCodes: string[];
};

type Challenge = { readonly member: SampleMember; readonly endsAt: number; triesLeft: number };

export type SampleAuthState = {
  readonly accounts: ReadonlyMap<string, SampleMember>;
  readonly now: () => Date;
  readonly latencyMs: number;
  signedIn: SampleMember | undefined;
  challenge: Challenge | undefined;
  passwordTriesLeft: number;
  pausedUntil: number;
  resetTokenUsed: boolean;
  replacing: boolean;
};

const member = (key: string, email: string, hasTotp: boolean): SampleMember => ({
  id: sampleId(`staff:${key}`),
  name: `Sample ${key}`,
  email,
  role: 'owner',
  password: SAMPLE_STAFF_AUTH.password,
  hasTotp,
  backupCodes: hasTotp ? [SAMPLE_STAFF_AUTH.backupCode] : [],
});

export const createAuthState = (options: {
  readonly latencyMs: number;
  readonly now: () => Date;
  readonly signedInAs: 'team' | 'setup' | undefined;
}): SampleAuthState => {
  const team = member('auth-team', SAMPLE_STAFF_AUTH.email, true);
  const setup = member('auth-setup', SAMPLE_STAFF_AUTH.setupEmail, false);
  const signedIn = { team, setup, none: undefined }[options.signedInAs ?? 'none'];
  return {
    accounts: new Map([team, setup].map((item) => [item.email, item])),
    now: options.now,
    latencyMs: options.latencyMs,
    signedIn,
    challenge: undefined,
    passwordTriesLeft: SAMPLE_STAFF_AUTH_RULES.passwordTries,
    pausedUntil: 0,
    resetTokenUsed: false,
    replacing: false,
  };
};

export const sessionOf = (state: SampleAuthState, staff: SampleMember): StaffSession => ({
  staff: {
    id: staff.id,
    name: staff.name,
    email: staff.email,
    role: staff.role,
    locale: 'ckb',
    hasTotp: staff.hasTotp,
  },
  twoFactorSetupRequired: !staff.hasTotp && (staff.role === 'owner' || staff.role === 'admin'),
  expiresAt: new Date(state.now().getTime() + SESSION_SECONDS * 1000).toISOString(),
});

const wait = (ms: number, signal: AbortSignal | undefined) =>
  new Promise<void>((resolve, reject) => {
    if (ms <= 0) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

/** Answers after the sample's delay, as a network call would. */
export const answerAuth = async <Result>(
  state: SampleAuthState,
  options: CallOptions | undefined,
  run: () => Result,
) => {
  await wait(state.latencyMs, options?.signal);
  return run();
};

export const requireMember = (state: SampleAuthState) => {
  if (state.signedIn === undefined) throw sampleError('UNAUTHENTICATED', 'Sign in first.');
  return state.signedIn;
};

export const checkPassword = (staff: SampleMember, password: string) => {
  if (password !== staff.password) throw sampleError('INVALID_CREDENTIALS', 'Wrong password.');
};

export const checkCode = (code: string) => {
  if (code !== SAMPLE_STAFF_AUTH.code) throw sampleError('TWO_FACTOR_INVALID', 'Wrong code.');
};

export const newBackupCodes = () =>
  Array.from({ length: 10 }, (_, index) => `SAMPL-${String(index + 1).padStart(5, '0')}`);

/** A backup code works once. */
export const isRightCode = (member: SampleMember, { method, code }: TwoFactorVerifyRequest) => {
  if (method === 'totp') return code === SAMPLE_STAFF_AUTH.code;
  const index = member.backupCodes.indexOf(code.toUpperCase());
  if (index === -1) return false;
  member.backupCodes.splice(index, 1);
  return true;
};
