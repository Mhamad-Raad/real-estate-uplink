import 'server-only';
import { createHttpApi } from '@uplink/api-client/http';
import { headers } from 'next/headers';
import { cache } from 'react';
import { apiPrivateOrigin } from './api-config';
import { forwardedIdentity } from './api-proxy';

/**
 * The API over the private network for this request's server render, as the browser that asked:
 * its cookies and address go along. Server renders only read (GET), which needs no Origin. Undefined
 * on sample data.
 */
export const getServerHttpApi = cache(async () => {
  const origin = apiPrivateOrigin();
  if (origin === undefined) return undefined;
  const identity = Object.fromEntries(forwardedIdentity(await headers()));
  return createHttpApi({ baseUrl: origin, headers: () => identity });
});
