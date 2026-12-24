import 'server-only';
import type { StaffSession } from '@uplink/contracts';
import { redirect } from 'next/navigation';
import { getServerHttpApi } from './server-http';

const sessionOrSignIn = async () => {
  const api = await getServerHttpApi();
  if (api === undefined) return undefined;
  const session = await api.auth.getSession();
  if (session === null) redirect('/login');
  return session;
};

/**
 * The signed-in member for a dashboard page. Nobody signed in goes to sign-in, and an owner or admin
 * without two-factor goes to its setup first. Undefined on sample data, which has no sign-in.
 */
export const requireStaffSession = async (): Promise<StaffSession | undefined> => {
  const session = await sessionOrSignIn();
  if (session?.twoFactorSetupRequired === true) redirect('/login/two-factor');
  return session;
};

/** The two-factor setup page: only for a signed-in member who still needs it. */
export const requireTwoFactorSetup = async () => {
  const session = await sessionOrSignIn();
  if (session !== undefined && !session.twoFactorSetupRequired) redirect('/overview');
};

/** The sign-in page: a member who is already signed in goes on, to two-factor setup if needed. */
export const leaveSignInWhenSignedIn = async () => {
  const api = await getServerHttpApi();
  if (api === undefined) return;
  const session = await api.auth.getSession();
  if (session === null) return;
  redirect(session.twoFactorSetupRequired ? '/login/two-factor' : '/overview');
};
