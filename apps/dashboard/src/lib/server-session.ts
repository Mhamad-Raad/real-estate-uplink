import 'server-only';
import type { StaffSession } from '@uplink/contracts';
import type { Route } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerHttpApi } from './server-http';
import { PAGE_PATH_HEADER, pageAfterSignIn, signInPath } from './sign-in-path';

/** The page this render is for, to come back to after sign-in. */
const thisPage = async () => (await headers()).get(PAGE_PATH_HEADER);

const sessionOrSignIn = async () => {
  const api = await getServerHttpApi();
  if (api === undefined) return undefined;
  const session = await api.auth.getSession();
  if (session === null) redirect(signInPath(await thisPage()));
  return session;
};

/**
 * The signed-in member for a dashboard page. Nobody signed in goes to sign-in, and an owner or admin
 * without two-factor goes to its setup first. Undefined on sample data, which has no sign-in.
 */
export const requireStaffSession = async (): Promise<StaffSession | undefined> => {
  const session = await sessionOrSignIn();
  if (session?.twoFactorSetupRequired === true) {
    redirect(signInPath(await thisPage(), '/login/two-factor'));
  }
  return session;
};

/** The two-factor setup page: only for a signed-in member who still needs it. */
export const requireTwoFactorSetup = async (returnTo: Route | undefined) => {
  const session = await sessionOrSignIn();
  if (session !== undefined && !session.twoFactorSetupRequired) {
    redirect(pageAfterSignIn(session, returnTo));
  }
};

/** The sign-in page: a member who is already signed in goes on, to two-factor setup if needed. */
export const leaveSignInWhenSignedIn = async (returnTo?: Route) => {
  const api = await getServerHttpApi();
  if (api === undefined) return;
  const session = await api.auth.getSession();
  if (session === null) return;
  redirect(pageAfterSignIn(session, returnTo));
};
