// @vitest-environment node
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ cookie: '__Host-uplink.session_token=s1' })),
}));
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
const { getServerHttpApi } = await import('./server-http');
const { leaveSignInWhenSignedIn } = await import('./server-session');

const signedIn = async (email: string) => {
  const auth = createSampleStaffAuth();
  const { status } = await auth.signIn({ email, password: SAMPLE_STAFF_AUTH.password });
  if (status !== 'signedIn')
    await auth.verifyTwoFactor({ method: 'totp', code: SAMPLE_STAFF_AUTH.code });
  return auth.getSession();
};

const sent: Request[] = [];
const answerWith = (status: number, body: unknown) => {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: URL | RequestInfo, init?: RequestInit) => {
      sent.push(new Request(input, init));
      return Promise.resolve(Response.json(body, { status }));
    }),
  );
};
const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Sign in', requestId: 'r1' } };

beforeEach(() => {
  vi.stubEnv('API_PRIVATE_ORIGIN', 'http://api.internal:4000');
  sent.length = 0;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('server reads', () => {
  it('go to sign-in when the API says the session ended', async () => {
    answerWith(401, unauthenticated);
    const api = await getServerHttpApi();
    await expect(api?.staff.getSettings()).rejects.toThrow('redirect /login');
  });

  it('ask the API not to move the session end, with the browser cookie', async () => {
    answerWith(401, unauthenticated);
    await (await getServerHttpApi())?.auth.getSession();
    expect(sent[0]?.headers.get('x-session-refresh')).toBe('off');
    expect(sent[0]?.headers.get('cookie')).toBe('__Host-uplink.session_token=s1');
  });
});

describe('the sign-in page', () => {
  it('stays for nobody signed in', async () => {
    answerWith(401, unauthenticated);
    await expect(leaveSignInWhenSignedIn()).resolves.toBeUndefined();
  });

  it('sends a signed-in member on to the overview', async () => {
    const session = await signedIn(SAMPLE_STAFF_AUTH.email);
    answerWith(200, { session: { ...session, twoFactorSetupRequired: false } });
    await expect(leaveSignInWhenSignedIn()).rejects.toThrow('redirect /overview');
  });

  it('sends an owner without two-factor to its setup', async () => {
    const session = await signedIn(SAMPLE_STAFF_AUTH.setupEmail);
    answerWith(200, { session: { ...session, twoFactorSetupRequired: true } });
    await expect(leaveSignInWhenSignedIn()).rejects.toThrow('redirect /login/two-factor');
  });

  it('stays on sample data', async () => {
    vi.stubEnv('API_PRIVATE_ORIGIN', '');
    await expect(leaveSignInWhenSignedIn()).resolves.toBeUndefined();
  });
});
