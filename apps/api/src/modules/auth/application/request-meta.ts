import { addressSubject } from '../../../shared/kernel/address-subject.ts';
import type { RequestOrigin } from '../../audit/application/audit-trail.ts';

/** What the HTTP layer knows about a request that is not signed in yet. */
export type RequestMeta = RequestOrigin & { readonly userAgent: string | null };

/**
 * The address a limit counts under (IPv6 per /64). Requests whose address is unknown share one
 * bucket, so they cannot get around a limit; the HTTP layer refuses sign-in writes without one.
 */
export const ipSubject = (meta: RequestOrigin) =>
  meta.ip === null ? 'unknown' : addressSubject(meta.ip);
