import { createSampleApi } from '@uplink/api-client/sample';

/** A little delay, so loading states show as they will on a real network. */
const LATENCY_MS = 300;

/**
 * Every screen reads the sample data through the same hooks it uses with the real API
 * (`app-api.ts`). Iteration 5 leaves only the HTTP adapter in `app/_layout.tsx` and deletes the folder.
 */
export const sampleApi = createSampleApi({ latencyMs: LATENCY_MS });
