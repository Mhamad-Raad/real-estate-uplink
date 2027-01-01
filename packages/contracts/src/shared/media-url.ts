import { z } from 'zod';

/**
 * Servers on this computer (the local storage, test servers), as a browser, the simulator and the
 * Android emulator (`10.0.2.2`) reach it.
 */
const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '10.0.2.2']);

/**
 * The private addresses of a home or office network (RFC 1918), which nothing on the internet can
 * have: a real phone reaches a developer's computer on the same Wi-Fi by one of them. Whole
 * addresses only, without leading zeros, so no domain name and no other way to write one passes.
 */
const BYTE = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const PRIVATE_ADDRESS = new RegExp(
  `^(?:10\\.${BYTE}|172\\.(?:1[6-9]|2\\d|3[01])|192\\.168)\\.${BYTE}\\.${BYTE}$`,
);

const isLocalHost = (host: string) => LOCAL_HOSTS.has(host) || PRIVATE_ADDRESS.test(host);

// Read with a pattern, not `URL`, which React Native implements only in part. The host allows no
// `@`, so a URL with a user name or password does not match.
const MEDIA_URL = /^(https?):\/\/([^/?#@:]+)(:\d{1,5})?(?:\/[^?#]*)?(\?[^#]*)?(#.*)?$/;

type MediaUrlParts = {
  readonly isHttps: boolean;
  readonly host: string;
  readonly origin: string;
  readonly hasExtra: boolean;
};

export const mediaUrlParts = (url: string): MediaUrlParts | undefined => {
  const match = MEDIA_URL.exec(url);
  if (!match) return undefined;
  const [, scheme = '', host = '', port = '', query, hash] = match;
  return {
    isHttps: scheme === 'https',
    host,
    origin: `${scheme}://${host}${port}`,
    hasExtra: query !== undefined || hash !== undefined,
  };
};

/**
 * The scheme, host and port of a media URL, as in `https://media.example.com`. Anything that is not
 * an http(s) URL, such as `about:blank`, has none.
 */
export const mediaOrigin = (url: string): string | undefined => mediaUrlParts(url)?.origin;

/**
 * The one rule for the address of a photo or a tour image. The API serves https, and its settings
 * refuse anything else in production. Plain http is only for servers on this computer or its own
 * network: store builds for Android load none of it, and neither does their tour page. iOS itself
 * would, as every build may reach the local network, so there the API's settings are what counts.
 * Printable ASCII (the API percent-encodes the rest), and no login.
 */
export const mediaUrlSchema = z
  .url({ protocol: /^https?$/ })
  .regex(/^[!#-[\]-~]+$/, { error: 'Media URLs are printable ASCII without quotes.' })
  .refine((url) => {
    const parts = mediaUrlParts(url);
    return parts !== undefined && (parts.isHttps || isLocalHost(parts.host));
  }, 'Media URLs use https, except on the local network, and hold no login.');
