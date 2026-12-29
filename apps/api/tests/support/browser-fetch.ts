import type { FetchLike } from '@uplink/api-client/http';
import { DASHBOARD } from './staff-browser.ts';

type Requester = {
  readonly request: (path: string, init?: RequestInit) => Response | Promise<Response>;
};

let browsers = 0;

/**
 * `fetch` for the HTTP adapter, answered by the app in memory as a browser on the dashboard
 * would see it: cookies kept, the dashboard's Origin, and an address of its own.
 */
export const browserFetch = (
  app: Requester,
  {
    origin = DASHBOARD,
    extra = {},
  }: { readonly origin?: string; readonly extra?: Record<string, string> } = {},
): FetchLike => {
  browsers += 1;
  const address = `10.9.${String(Math.floor(browsers / 250))}.${String(browsers % 250)}`;
  const jar = new Map<string, string>();
  return async (input, init) => {
    const url = new URL(input);
    const headers = new Headers(init.headers);
    headers.set('Origin', origin);
    headers.set('X-Test-Ip', address);
    for (const [name, value] of Object.entries(extra)) headers.set(name, value);
    if (jar.size > 0) headers.set('Cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await app.request(`${url.pathname}${url.search}`, { ...init, headers });
    for (const write of res.headers.getSetCookie()) {
      const [pair = '', ...attributes] = write.split(';');
      const [name = '', value = ''] = pair.trim().split(/=(.*)/s);
      const gone = value === '' || attributes.some((part) => /^\s*max-age=0\s*$/i.test(part));
      if (gone) jar.delete(name);
      else jar.set(name, value);
    }
    return res;
  };
};
