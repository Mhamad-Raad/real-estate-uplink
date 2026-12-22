'use client';

import { type ReactNode, useState } from 'react';
import { SignInProvider } from '@/features/auth/sign-in-context';
import type { SignInPort } from '@/features/auth/sign-in-port';
import { createSampleSignIn } from '@/mocks';

/** A little delay, so the loading state on each step shows as it will on a real network. */
const LATENCY_MS = 400;

/** Iteration 1: both sign-in steps use the sample adapter. Iteration 2 passes the real one here. */
export const SampleSignIn = ({ children }: { readonly children: ReactNode }) => {
  const [port] = useState<SignInPort>(() => createSampleSignIn({ latencyMs: LATENCY_MS }));
  return <SignInProvider port={port}>{children}</SignInProvider>;
};
