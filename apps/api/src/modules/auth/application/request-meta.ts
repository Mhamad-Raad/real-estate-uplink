import type { RequestOrigin } from '../../audit/application/audit-trail.ts';

/** What the HTTP layer knows about a request that is not signed in yet. */
export type RequestMeta = RequestOrigin & { readonly userAgent: string | null };

/** Requests whose address is unknown share one bucket, so they cannot get around a limit. */
export const ipSubject = (meta: RequestOrigin) => meta.ip ?? 'unknown';
