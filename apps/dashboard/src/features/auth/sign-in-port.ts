/**
 * How the dashboard signs a staff member in: email and password, then the six-digit code from an
 * authenticator app (PLAN §5). Iteration 1 plugs in a sample adapter; Iteration 2 the real one.
 * Expected answers are results; a thrown error means the call itself failed (network, server).
 */
export type PasswordResult =
  /** The details are right; the code step is next. */
  | { readonly kind: 'code_needed'; readonly challengeId: string }
  | { readonly kind: 'wrong_details'; readonly triesLeft: number }
  | { readonly kind: 'locked'; readonly until: Date };

export type CodeResult =
  | { readonly kind: 'signed_in' }
  | { readonly kind: 'wrong_code'; readonly triesLeft: number }
  /** Too many wrong codes: the sign-in starts again from the first step. */
  | { readonly kind: 'too_many_tries' }
  | { readonly kind: 'expired' };

export type SignInPort = {
  readonly signInWithPassword: (details: {
    readonly email: string;
    readonly password: string;
  }) => Promise<PasswordResult>;
  readonly verifyCode: (step: {
    readonly challengeId: string;
    readonly code: string;
  }) => Promise<CodeResult>;
};
