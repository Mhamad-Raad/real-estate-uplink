'use client';

import { UplinkApiProvider } from '@uplink/api-client';
import { createHttpApi } from '@uplink/api-client/http';
import type { PrivateSampleHouse } from '@uplink/api-client/sample';
import { type ReactNode, useState } from 'react';
import type { ApiMode } from '@/lib/api-config';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { withRealStaff } from './real-staff';
import { createLazySampleApi, createLazySampleAuth } from './sample-apis';

/** A session that ended while a page was open: start again at sign-in. */
const toSignIn = () => {
  if (!window.location.pathname.startsWith('/login')) window.location.assign('/login');
};

const createApis = (mode: ApiMode, privateHouses: readonly PrivateSampleHouse[]) => {
  const sample = createLazySampleApi(privateHouses);
  switch (mode) {
    case 'sample':
      return { api: sample, auth: createLazySampleAuth() };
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
  privateHouses = [],
  children,
}: {
  readonly mode: ApiMode;
  /** The private sample houses the server found; empty except in development on a team computer. */
  readonly privateHouses?: readonly PrivateSampleHouse[];
  readonly children: ReactNode;
}) => {
  const [{ api, auth }] = useState(() => createApis(mode, privateHouses));
  return (
    <UplinkApiProvider api={api}>
      <StaffAuthProvider auth={auth}>{children}</StaffAuthProvider>
    </UplinkApiProvider>
  );
};
