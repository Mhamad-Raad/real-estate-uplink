'use client';

import type { ApiErrorCode } from '@uplink/contracts';
import { createQueryClient, queryKeys, type StaffApi, UplinkApiProvider } from '@uplink/api-client';
import { createHttpApi } from '@uplink/api-client/http';
import {
  createSampleApi,
  createSampleStaffAuth,
  type PrivateSampleHouse,
  type SampleApiControls,
} from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';
import type { ApiMode } from '@/lib/api-config';
import { SampleSectionsProvider } from '@/lib/sample-sections';
import { currentPage, signInPath } from '@/lib/sign-in-path';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { SAMPLE_SECTIONS, withRealStaff } from './real-staff';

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

const createSample = (privateHouses: readonly PrivateSampleHouse[]) => {
  const setup = typeof window === 'undefined' ? undefined : window.uplinkSampleSetup;
  const api = createSampleApi({
    latencyMs: setup?.latencyMs ?? LATENCY_MS,
    failure: setup?.failure ?? null,
    privateHouses,
  });
  if (typeof window !== 'undefined') {
    window.uplinkSampleControls = api.controls;
    window.uplinkSampleStaff = api.staff;
  }
  return api;
};

/** A session that ended while a page was open: start again at sign-in. */
const toSignIn = () => {
  if (!window.location.pathname.startsWith('/login')) {
    window.location.assign(signInPath(currentPage()));
  }
};

const createApis = (mode: ApiMode, privateHouses: readonly PrivateSampleHouse[]) => {
  const sample = createSample(privateHouses);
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
 * A server render reads a sample copy of its own, which knows nothing of what was changed in this
 * tab. It serves for the first paint only: the browser's copy is read at once.
 */
const createClient = (mode: ApiMode) => {
  const client = createQueryClient();
  const sampled =
    mode === 'sample'
      ? [queryKeys.staff.all()]
      : [queryKeys.staff.overview(), queryKeys.staff.activity()];
  for (const queryKey of sampled) client.setQueryDefaults(queryKey, { initialDataUpdatedAt: 0 });
  return client;
};

/**
 * The API the pages and sign-in talk to. One copy per browser tab, made on mount, so a server
 * render never shares sample changes between visits.
 */
export const DashboardApiProvider = ({
  mode,
  privateHouses = [],
  children,
}: {
  readonly mode: ApiMode;
  /** The private sample houses the server found; empty except in development on a team computer. */
  readonly privateHouses?: readonly PrivateSampleHouse[];
  readonly children: ReactNode;
}) => {
  const [{ api, auth }] = useState(() => createApis(mode, privateHouses));
  const [queryClient] = useState(() => createClient(mode));
  return (
    <UplinkApiProvider api={api} queryClient={queryClient}>
      <SampleSectionsProvider sections={mode === 'api' ? SAMPLE_SECTIONS : []}>
        <StaffAuthProvider auth={auth}>{children}</StaffAuthProvider>
      </SampleSectionsProvider>
    </UplinkApiProvider>
  );
};
