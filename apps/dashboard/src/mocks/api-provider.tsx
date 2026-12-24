'use client';

import type { ApiErrorCode } from '@uplink/contracts';
import { UplinkApiProvider } from '@uplink/api-client';
import { createHttpApi } from '@uplink/api-client/http';
import {
  createSampleApi,
  createSampleStaffAuth,
  type SampleApiControls,
} from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';
import type { ApiMode } from '@/lib/api-config';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { withRealStaff } from './real-staff';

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
  }
}

const createSample = () => {
  const setup = typeof window === 'undefined' ? undefined : window.uplinkSampleSetup;
  const api = createSampleApi({
    latencyMs: setup?.latencyMs ?? LATENCY_MS,
    failure: setup?.failure ?? null,
  });
  if (typeof window !== 'undefined') window.uplinkSampleControls = api.controls;
  return api;
};

/** A session that ended while a page was open: start again at sign-in. */
const toSignIn = () => {
  if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
};

const createApis = (mode: ApiMode) => {
  const sample = createSample();
  switch (mode) {
    case 'sample':
      return { api: sample, auth: createSampleStaffAuth({ latencyMs: SIGN_IN_LATENCY_MS }) };
    case 'api': {
      // Same origin: the dashboard passes `/v1/staff/*` on to the API.
      const http = createHttpApi({ baseUrl: '', onUnauthenticated: toSignIn });
      return { api: withRealStaff(sample, http), auth: http.auth };
    }
  }
};

/**
 * The API the pages and sign-in talk to. One copy per browser tab, made on mount, so a server
 * render never shares sample changes between visits.
 */
export const DashboardApiProvider = ({
  mode,
  children,
}: {
  readonly mode: ApiMode;
  readonly children: ReactNode;
}) => {
  const [{ api, auth }] = useState(() => createApis(mode));
  return (
    <UplinkApiProvider api={api}>
      <StaffAuthProvider auth={auth}>{children}</StaffAuthProvider>
    </UplinkApiProvider>
  );
};
