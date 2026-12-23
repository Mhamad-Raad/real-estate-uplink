/**
 * Iteration 1 sign-in, in memory, with no real account behind it: one sample team member, a fixed
 * code, and the lockouts the real one will have (PLAN §5). Iteration 2 replaces it with the API.
 */
export const SAMPLE_SIGN_IN = {
  email: 'team.sample@example.com',
  password: 'sample-password',
  code: '123456',
} as const;

export const SAMPLE_SIGN_IN_RULES = {
  passwordTries: 5,
  lockMinutes: 15,
  codeTries: 5,
  codeMinutes: 5,
} as const;

type Options = { readonly latencyMs?: number; readonly now?: () => Date };
type Details = { readonly email: string; readonly password: string };
type CodeStep = { readonly challengeId: string; readonly code: string };
type Challenge = { readonly expiresAt: number; triesLeft: number };

const MINUTE_MS = 60_000;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const isRightDetails = ({ email, password }: Details) =>
  email.trim().toLowerCase() === SAMPLE_SIGN_IN.email && password === SAMPLE_SIGN_IN.password;

/** Wrong passwords count up to a lock; the lock ends on its own after a while. */
const createPasswordCheck = (now: () => Date) => {
  let triesLeft: number = SAMPLE_SIGN_IN_RULES.passwordTries;
  let lockedUntil: number | undefined;
  return (details: Details) => {
    const at = now().getTime();
    if (lockedUntil !== undefined && at < lockedUntil) {
      return { kind: 'locked', until: new Date(lockedUntil) } as const;
    }
    if (lockedUntil !== undefined || isRightDetails(details)) {
      lockedUntil = undefined;
      triesLeft = SAMPLE_SIGN_IN_RULES.passwordTries;
    }
    if (isRightDetails(details)) return { kind: 'right' } as const;
    triesLeft -= 1;
    if (triesLeft > 0) return { kind: 'wrong_details', triesLeft } as const;
    lockedUntil = at + SAMPLE_SIGN_IN_RULES.lockMinutes * MINUTE_MS;
    return { kind: 'locked', until: new Date(lockedUntil) } as const;
  };
};

/** One challenge per right password: a few minutes and a few tries for its code. */
const createChallenges = (now: () => Date) => {
  const open = new Map<string, Challenge>();
  let issued = 0;
  const start = () => {
    issued += 1;
    const challengeId = `sample-challenge-${String(issued)}`;
    open.set(challengeId, {
      expiresAt: now().getTime() + SAMPLE_SIGN_IN_RULES.codeMinutes * MINUTE_MS,
      triesLeft: SAMPLE_SIGN_IN_RULES.codeTries,
    });
    return challengeId;
  };
  const check = ({ challengeId, code }: CodeStep) => {
    const challenge = open.get(challengeId);
    if (!challenge || now().getTime() >= challenge.expiresAt) {
      open.delete(challengeId);
      return { kind: 'expired' } as const;
    }
    if (code === SAMPLE_SIGN_IN.code) {
      open.delete(challengeId);
      return { kind: 'signed_in' } as const;
    }
    challenge.triesLeft -= 1;
    if (challenge.triesLeft > 0) {
      return { kind: 'wrong_code', triesLeft: challenge.triesLeft } as const;
    }
    open.delete(challengeId);
    return { kind: 'too_many_tries' } as const;
  };
  return { start, check };
};

export const createSampleSignIn = ({ latencyMs = 0, now = () => new Date() }: Options = {}) => {
  const checkPassword = createPasswordCheck(now);
  const challenges = createChallenges(now);
  return {
    signInWithPassword: async (details: Details) => {
      await wait(latencyMs);
      const result = checkPassword(details);
      return result.kind === 'right'
        ? ({ kind: 'code_needed', challengeId: challenges.start() } as const)
        : result;
    },
    verifyCode: async (step: CodeStep) => {
      await wait(latencyMs);
      return challenges.check(step);
    },
  };
};
