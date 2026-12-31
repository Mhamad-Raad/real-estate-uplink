import type { StaffApi, StaffAuthApi, UplinkApi } from '@uplink/api-client';
import type { PrivateSampleHouse, SampleApiControls } from '@uplink/api-client/sample';
import type { ApiErrorCode } from '@uplink/contracts';
import { loadOnce, onFirstCall } from './on-first-call';

/** A little delay, so loading states show as they will on a real network. */
const LATENCY_MS = 300;
const SIGN_IN_LATENCY_MS = 400;

type SampleSetup = { readonly latencyMs?: number; readonly failure?: ApiErrorCode | null };

declare global {
  // Window is an interface in the DOM types, so it is extended the same way.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    /** Set before the page loads (Playwright's `addInitScript`) to start slow or failing. */
    uplinkSampleSetup?: SampleSetup;
    /** The sample API's switches, so tests can heal a failure and check the retry. */
    uplinkSampleControls?: SampleApiControls;
    /** The sample API itself, so tests can save as someone else while a page is open. */
    uplinkSampleStaff?: StaffApi;
  }
}

const loadAdapter = () => import('./sample-adapter');

/** The sample API. Its code and data come with the first call, so most pages never load them. */
export const createLazySampleApi = (privateHouses: readonly PrivateSampleHouse[]): UplinkApi => {
  const setup = typeof window === 'undefined' ? undefined : window.uplinkSampleSetup;
  // Changed by the switches before the samples are there, and handed over when they come.
  const start = { latencyMs: setup?.latencyMs ?? LATENCY_MS, failure: setup?.failure ?? null };
  let loaded: SampleApiControls | undefined;
  const load = loadOnce(async () => {
    const { createSampleApi } = await loadAdapter();
    const api = createSampleApi({ ...start, privateHouses });
    loaded = api.controls;
    return api;
  });
  const api: UplinkApi = {
    public: onFirstCall(async () => (await load()).public),
    staff: onFirstCall(async () => (await load()).staff),
  };
  if (typeof window !== 'undefined') {
    window.uplinkSampleControls = {
      setLatency: (ms) => {
        start.latencyMs = ms;
        loaded?.setLatency(ms);
      },
      setFailure: (code) => {
        start.failure = code;
        loaded?.setFailure(code);
      },
    };
    window.uplinkSampleStaff = api.staff;
  }
  return api;
};

export const createLazySampleAuth = (): StaffAuthApi =>
  onFirstCall(
    loadOnce(async () =>
      (await loadAdapter()).createSampleStaffAuth({ latencyMs: SIGN_IN_LATENCY_MS }),
    ),
  );
