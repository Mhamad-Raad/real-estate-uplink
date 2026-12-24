import { APIError } from 'better-auth/api';
import type { AuthCookies, CookieWrites, SessionInfo, SessionRead } from '../application/ports.ts';
import type { StaffAuth } from './better-auth.ts';

export const WRONG_PASSWORD = new Set(['INVALID_EMAIL_OR_PASSWORD', 'INVALID_PASSWORD']);
export const WRONG_CODE = new Set(['INVALID_CODE', 'INVALID_BACKUP_CODE']);

// A write that lost to a parallel one (a backup code spent twice at once) comes without a code.
export const LOST_RACE = 'CONFLICT';
const CONFLICT_STATUS = 409;

/** The library's error code, or rethrows: anything else is a real failure. */
export const codeOf = (error: unknown): string => {
  if (error instanceof APIError && typeof error.body?.code === 'string') return error.body.code;
  if (error instanceof APIError && error.statusCode === CONFLICT_STATUS) return LOST_RACE;
  throw error;
};

export const headersOf = (cookies: AuthCookies) =>
  new Headers(cookies.header === null ? {} : { cookie: cookies.header });

export const writesOf = (headers: Headers): CookieWrites => headers.getSetCookie();

/** The cookies just set, as the next request would send them. */
export const cookiesAfter = (writes: CookieWrites): AuthCookies => ({
  header: writes.map((write) => write.split(';', 1)[0] ?? '').join('; '),
});

type RawSession = {
  readonly id: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
};

const sessionInfo = (session: RawSession): SessionInfo => ({
  id: session.id,
  staffId: session.userId,
  signedInAt: new Date(session.createdAt),
  expiresAt: new Date(session.expiresAt),
});

export const readSession = async (
  { auth }: StaffAuth,
  cookies: AuthCookies,
  read: SessionRead = { refresh: true },
) => {
  const { headers, response } = await auth.api.getSession({
    headers: headersOf(cookies),
    query: { disableRefresh: !read.refresh },
    returnHeaders: true,
  });
  return response === null
    ? null
    : { session: sessionInfo(response.session), cookies: writesOf(headers) };
};

/** Runs a call that checks the password again; a wrong one is an answer, not a failure. */
export const withPassword = async <T extends object>(work: () => Promise<T>) => {
  try {
    return { kind: 'ok' as const, ...(await work()) };
  } catch (error) {
    if (WRONG_PASSWORD.has(codeOf(error))) return { kind: 'wrongPassword' as const };
    throw error;
  }
};
