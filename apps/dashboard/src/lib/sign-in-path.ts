import type { StaffSession } from '@uplink/contracts';
import type { Route } from 'next';

/** Request header with the page a server render is for; `proxy.ts` sets it on every page. */
export const PAGE_PATH_HEADER = 'x-page-path';

const HOME: Route = '/overview';
const RETURN_TO = 'from';
/** Stands in for our own address, which a server render does not know. */
const HERE = 'http://dashboard.invalid';
/** Not pages to come back to: sign-in itself and the API. */
const NOT_A_PAGE = /^\/(?:login|v1)(?:\/|$)/;

/**
 * A page of this dashboard to come back to after sign-in, or undefined. The value comes from the
 * address bar, so anyone can write it: only a path on this site passes, never another site
 * (`//evil.example`, `/\evil.example`, `/.//evil.example`), and what passes is the parsed form.
 */
export const checkedReturnPath = (value: unknown): Route | undefined => {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined;
  const url = URL.parse(value, HERE);
  if (url?.origin !== HERE || url.pathname.startsWith('//')) return undefined;
  if (url.pathname === '/' || NOT_A_PAGE.test(url.pathname)) return undefined;
  return `${url.pathname}${url.search}` as Route;
};

type SignInStep = '/login' | '/login/code' | '/login/two-factor';

/** A step of sign-in that remembers the page to come back to, when there is one. */
export const signInPath = (returnTo: unknown, step: SignInStep = '/login'): Route => {
  const path = checkedReturnPath(returnTo);
  if (path === undefined || path === HOME) return step;
  return `${step}?${new URLSearchParams({ [RETURN_TO]: path }).toString()}` as Route;
};

/** The page open in the browser, to come back to. */
export const currentPage = () => `${window.location.pathname}${window.location.search}`;

/** What a sign-in page gets from Next.js. */
export type SignInPageProps = {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
};

/** The page to come back to, from the address of a sign-in page. */
export const returnPathOf = async ({ searchParams }: SignInPageProps) =>
  checkedReturnPath((await searchParams)[RETURN_TO]);

/** Where a full sign-in leads: an owner or admin without two-factor sets it up first. */
export const pageAfterSignIn = (
  { twoFactorSetupRequired }: Pick<StaffSession, 'twoFactorSetupRequired'>,
  returnTo: Route | undefined,
): Route =>
  twoFactorSetupRequired ? signInPath(returnTo, '/login/two-factor') : (returnTo ?? HOME);
