'use client';

import { createQueryClient, queryKeys, UplinkApiProvider } from '@uplink/api-client';
import { createHttpApi } from '@uplink/api-client/http';
import type { PrivateSampleHouse } from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';
import type { ApiMode } from '@/lib/api-config';
import { leaveForSignIn } from '@/lib/leave-for-sign-in';
import { SampleSectionsProvider } from '@/lib/sample-sections';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { SAMPLE_SECTIONS, withRealStaff } from './real-staff';
import { createLazySampleApi, createLazySampleAuth } from './sample-apis';

const createApis = (mode: ApiMode, privateHouses: readonly PrivateSampleHouse[]) => {
  const sample = createLazySampleApi(privateHouses);
  switch (mode) {
    case 'sample':
      return { api: sample, auth: createLazySampleAuth() };
    case 'api': {
      // Same origin: the dashboard passes `/v1/staff/*` on to the API.
      const http = createHttpApi({ baseUrl: '', onUnauthenticated: leaveForSignIn });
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
