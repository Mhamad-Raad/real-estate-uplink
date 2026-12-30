import { createSampleApi } from '@uplink/api-client/sample';

/** A little delay, so loading states show as they will on a real network. */
const LATENCY_MS = 300;

/**
 * Iteration 1: every screen reads the sample data through the same hooks it will use with the
 * real API. Iteration 5 swaps this for the HTTP adapter in `app/_layout.tsx` and deletes the folder.
 */
export const sampleApi = createSampleApi({ latencyMs: LATENCY_MS });
