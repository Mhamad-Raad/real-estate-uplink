'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { SignInPort } from './sign-in-port';

type SignIn = {
  readonly port: SignInPort;
  /** The challenge from the password step, kept while the code step is open. */
  readonly challengeId: string | undefined;
  readonly setChallengeId: (challengeId: string | undefined) => void;
};

const SignInContext = createContext<SignIn | undefined>(undefined);

/** Gives both sign-in steps the same port and carries the challenge from one step to the next. */
export const SignInProvider = ({
  port,
  children,
}: {
  readonly port: SignInPort;
  readonly children: ReactNode;
}) => {
  const [challengeId, setChallengeId] = useState<string>();
  const value = useMemo(() => ({ port, challengeId, setChallengeId }), [port, challengeId]);
  return <SignInContext value={value}>{children}</SignInContext>;
};

export const useSignIn = () => {
  const signIn = useContext(SignInContext);
  if (!signIn) throw new Error('useSignIn needs a SignInProvider above it.');
  return signIn;
};
