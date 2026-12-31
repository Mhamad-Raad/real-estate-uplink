import 'server-only';
import { createHttpApi } from '@uplink/api-client/http';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { apiPrivateOrigin } from './api-config';
import { forwardedIdentity } from './api-proxy-headers';
import { PAGE_PATH_HEADER, signInPath } from './sign-in-path';

/**
 * The API over the private network for this request's server render, as the browser that asked:
 * its cookies and address go along. Server renders only read (GET), which needs no Origin. They read
 * the session without moving its end, since a refreshed cookie could not reach the browser from here
 * (`SessionKeepAlive` refreshes it from the browser). Undefined on sample data.
 */
export const getServerHttpApi = cache(async () => {
  const origin = apiPrivateOrigin();
  if (origin === undefined) return undefined;
  const incoming = await headers();
  const identity = {
    ...Object.fromEntries(forwardedIdentity(incoming)),
    'X-Session-Refresh': 'off',
  };
  return createHttpApi({
    baseUrl: origin,
    headers: () => identity,
    // A session that ended goes to sign-in, as in the browser (the session check itself excepted).
    onUnauthenticated: () => redirect(signInPath(incoming.get(PAGE_PATH_HEADER))),
  });
});
