import type { CodeResult, PasswordResult } from './sign-in-port';

/** What can go wrong in a step, as the screen shows it. `failed` is a call that did not answer. */
export type PasswordProblem =
  Exclude<PasswordResult, { readonly kind: 'code_needed' }> | { readonly kind: 'failed' };
export type CodeProblem =
  Exclude<CodeResult, { readonly kind: 'signed_in' }> | { readonly kind: 'failed' };

/** Whole minutes left until a lock ends, at least 1, so the message never says "0 minutes". */
export const minutesUntil = (until: Date, now: Date) =>
  Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));

/** Problems after which the code step cannot go on: the sign-in starts again. */
export const endsTheCodeStep = (problem: CodeProblem) =>
  problem.kind === 'too_many_tries' || problem.kind === 'expired';
