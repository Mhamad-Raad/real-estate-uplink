import { fireEvent, render } from '@testing-library/react';
import type { StaffAuthApi } from '@uplink/api-client';
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import type { SignedInStaff } from '@uplink/contracts';
import { messages } from '@uplink/i18n/messages';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { setSigningOut } from '@/lib/signing-out';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { TranslatorProvider } from '@/lib/translator-provider';
import { SESSION_READ_INTERVAL_MS, SessionKeepAlive } from './session-keep-alive';

const loadPage = vi.fn<(path: string) => void>();
const reloadPage = vi.fn<() => void>();
vi.mock('@/lib/load-page', () => ({
  loadPage: (path: string) => {
    loadPage(path);
  },
  reloadPage: () => {
    reloadPage();
  },
}));

let path = '/overview';
vi.mock('next/navigation', () => ({ usePathname: () => path }));

type Member = Pick<SignedInStaff, 'id' | 'role'>;
const SOMEONE: Member = { id: '01a2a6d3-f21e-7648-93db-c8e13c41fd28', role: 'agent' };

const tab = (auth: StaffAuthApi, member: Member) => (
  <TranslatorProvider locale="en" words={messages.en}>
    <StaffAuthProvider auth={auth}>
      <SessionKeepAlive memberId={member.id} role={member.role} />
    </StaffAuthProvider>
  </TranslatorProvider>
);
const signIn = async (auth: StaffAuthApi) => {
  const { email, password, code } = SAMPLE_STAFF_AUTH;
  await auth.signIn({ email, password });
  return (await auth.verifyTwoFactor({ method: 'totp', code })).session;
};

beforeEach(() => {
  loadPage.mockReset();
  reloadPage.mockReset();
  path = '/overview';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SessionKeepAlive', () => {
  it('reads the session once from the browser and stays when it is live', async () => {
    const auth = createSampleStaffAuth();
    const { staff } = await signIn(auth);
    const getSession = vi.spyOn(auth, 'getSession');
    const { rerender } = render(tab(auth, staff));
    rerender(tab(auth, staff));
    await vi.waitFor(() => {
      expect(getSession).toHaveBeenCalledTimes(1);
    });
    await getSession.mock.results[0]?.value;
    expect(loadPage).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('sends a member whose session ended to sign-in, which remembers the page', async () => {
    window.history.replaceState(null, '', '/houses?status=draft');
    onTestFinished(() => {
      window.history.replaceState(null, '', '/');
    });
    render(tab(createSampleStaffAuth(), SOMEONE));
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/login?from=%2Fhouses%3Fstatus%3Ddraft');
    });
  });

  describe('in a tab that stays open', () => {
    const openTab = async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const auth = createSampleStaffAuth();
      const session = await signIn(auth);
      const getSession = vi.spyOn(auth, 'getSession').mockResolvedValue(session);
      const { rerender } = render(tab(auth, session.staff));
      const goTo = (next: string) => {
        path = next;
        rerender(tab(auth, session.staff));
      };
      await settled();
      return { getSession, goTo, session };
    };
    /** Lets the read that runs come back. */
    const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
    const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

    it('reads it again on every focus, one read at a time', async () => {
      const { getSession } = await openTab();
      fireEvent.focus(window);
      fireEvent.focus(window);
      expect(getSession).toHaveBeenCalledTimes(2);
      await settled();
      fireEvent.focus(window);
      expect(getSession).toHaveBeenCalledTimes(3);
      await settled();
      expect(reloadPage).not.toHaveBeenCalled();
    });

    it.each([
      ['someone else signed in', { id: SOMEONE.id }],
      ['the role changed', { role: 'viewer' as const }],
    ])('loads the page again when %s in the meantime', async (_, change) => {
      const { getSession, session } = await openTab();
      getSession.mockResolvedValue({ ...session, staff: { ...session.staff, ...change } });
      fireEvent.focus(window);
      await vi.waitFor(() => {
        expect(reloadPage).toHaveBeenCalledOnce();
      });
      expect(loadPage).not.toHaveBeenCalled();
      // Still here: they stayed for unsaved text, and are not asked again.
      await settled();
      fireEvent.focus(window);
      await settled();
      expect(getSession).toHaveBeenCalledTimes(3);
      expect(reloadPage).toHaveBeenCalledOnce();
    });

    it('leaves a sign-out that runs to finish on its own', async () => {
      const { getSession } = await openTab();
      getSession.mockResolvedValue(null);
      setSigningOut(true);
      onTestFinished(() => {
        setSigningOut(false);
      });
      fireEvent.focus(window);
      await settled();
      expect(loadPage).not.toHaveBeenCalled();
    });

    it('reads it again when the member opens another page', async () => {
      const { getSession, goTo } = await openTab();
      goTo('/areas');
      expect(getSession).toHaveBeenCalledTimes(1);
      wait(SESSION_READ_INTERVAL_MS);
      goTo('/houses');
      expect(getSession).toHaveBeenCalledTimes(2);
      await settled();
    });

    it('tries again on the next page after a read that failed', async () => {
      const reported = vi.fn();
      vi.stubGlobal('reportError', reported);
      onTestFinished(() => {
        vi.unstubAllGlobals();
      });
      const { getSession, goTo } = await openTab();
      wait(SESSION_READ_INTERVAL_MS);
      getSession.mockRejectedValueOnce(new Error('offline'));
      fireEvent.focus(window);
      await vi.waitFor(() => {
        expect(reported).toHaveBeenCalledTimes(1);
      });
      await settled();
      goTo('/areas');
      expect(getSession).toHaveBeenCalledTimes(3);
      expect(loadPage).not.toHaveBeenCalled();
    });
  });
});
