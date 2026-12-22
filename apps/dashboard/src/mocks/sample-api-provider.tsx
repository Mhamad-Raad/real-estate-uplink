'use client';

import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';

/** A little delay, so loading states show as they will on a real network. */
const LATENCY_MS = 300;

/**
 * Iteration 1: pages read the sample data through the same hooks they will use with the real API.
 * One copy per browser tab, made on mount, so a server render never shares changes between visits.
 * Iteration 2 swaps this for the HTTP adapter.
 */
export const SampleApiProvider = ({ children }: { readonly children: ReactNode }) => {
  const [api] = useState(() => createSampleApi({ latencyMs: LATENCY_MS }));
  return <UplinkApiProvider api={api}>{children}</UplinkApiProvider>;
};
