'use client';

import type { ApiErrorCode } from '@uplink/contracts';
import { UplinkApiProvider } from '@uplink/api-client';
import {
  createSampleApi,
  type PrivateSampleHouse,
  type SampleApiControls,
} from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';

/** A little delay, so loading states show as they will on a real network. */
const LATENCY_MS = 300;

type SampleSetup = { readonly latencyMs?: number; readonly failure?: ApiErrorCode | null };

declare global {
  // Window is an interface in the DOM types, so it is extended the same way.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    /** Set before the page loads (Playwright's `addInitScript`) to start slow or failing. */
    uplinkSampleSetup?: SampleSetup;
    /** The sample API's switches, so tests can heal a failure and check the retry. */
    uplinkSampleControls?: SampleApiControls;
  }
}

const createApi = (privateHouses: readonly PrivateSampleHouse[]) => {
  const setup = typeof window === 'undefined' ? undefined : window.uplinkSampleSetup;
  const api = createSampleApi({
    latencyMs: setup?.latencyMs ?? LATENCY_MS,
    failure: setup?.failure ?? null,
    privateHouses,
  });
  if (typeof window !== 'undefined') window.uplinkSampleControls = api.controls;
  return api;
};

/**
 * Iteration 1: pages read the sample data through the same hooks they will use with the real API.
 * One copy per browser tab, made on mount, so a server render never shares changes between visits.
 * Iteration 2 swaps this for the HTTP adapter.
 */
export const SampleApiProvider = ({
  children,
  privateHouses = [],
}: {
  readonly children: ReactNode;
  /** The private sample houses the server found; empty except in development on a team computer. */
  readonly privateHouses?: readonly PrivateSampleHouse[];
}) => {
  const [api] = useState(() => createApi(privateHouses));
  return <UplinkApiProvider api={api}>{children}</UplinkApiProvider>;
};
