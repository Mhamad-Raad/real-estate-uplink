import { isIP } from 'node:net';

export type ClientIpOptions = {
  /** True only behind our own proxy, which appends the real client address to X-Forwarded-For. */
  readonly trustProxy: boolean;
};

/**
 * The client's address. Behind our proxy it is the last X-Forwarded-For entry (the one the proxy
 * added; earlier entries come from the client and can be made up). Null when unknown or malformed.
 */
export const resolveClientIp = (
  { trustProxy }: ClientIpOptions,
  forwardedFor: string | undefined,
  socketAddress: string | undefined,
): string | null => {
  const candidate = trustProxy ? forwardedFor?.split(',').at(-1)?.trim() : socketAddress;
  return candidate !== undefined && isIP(candidate) !== 0 ? candidate : null;
};
