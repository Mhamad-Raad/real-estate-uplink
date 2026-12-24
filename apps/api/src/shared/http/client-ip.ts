import { isIP } from 'node:net';

export type ClientIpOptions = {
  /** How many of our own proxies stand in front, each appending to X-Forwarded-For. */
  readonly proxyHops: number;
};

/**
 * The client's address. Behind `proxyHops` proxies it is that many entries from the end of
 * X-Forwarded-For (the one our outermost proxy added; earlier entries come from the client and
 * can be made up). Null when unknown, malformed, or when fewer proxies added entries than we have.
 */
export const resolveClientIp = (
  { proxyHops }: ClientIpOptions,
  forwardedFor: string | undefined,
  socketAddress: string | undefined,
): string | null => {
  const entries = forwardedFor?.split(',').map((entry) => entry.trim()) ?? [];
  const candidate = proxyHops === 0 ? socketAddress : entries[entries.length - proxyHops];
  return candidate !== undefined && isIP(candidate) !== 0 ? candidate : null;
};
