import { act, fireEvent, render } from '@testing-library/react';
import type { StaffAuthApi } from '@uplink/api-client';
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import type { SignedInStaff } from '@uplink/contracts';
import { messages } from '@uplink/i18n/messages';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { leaveForSignIn } from '@/lib/leave-for-sign-in';
import { setSigningOut } from '@/lib/signing-out';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { TranslatorProvider } from '@/lib/translator-provider';
import { useLeaveGuard } from '@/lib/use-leave-guard';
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

const toasts = vi.hoisted(() => ({ error: vi.fn(), dismiss: vi.fn() }));
vi.mock('@/ui', () => ({ toast: toasts }));

const Unsaved = () => {
  useLeaveGuard(true);
  return null;
};

const tab = (auth: StaffAuthApi, member: Member, hasChanges = false) => (
  <TranslatorProvider locale="en" words={messages.en}>
    <StaffAuthProvider auth={auth}>
      <SessionKeepAlive memberId={member.id} role={member.role} />
      {hasChanges && <Unsaved />}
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
  toasts.error.mockReset();
  toasts.dismiss.mockReset();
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
    const openTab = async (hasChanges = false) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const auth = createSampleStaffAuth();
      const session = await signIn(auth);
      const getSession = vi.spyOn(auth, 'getSession').mockResolvedValue(session);
      const { rerender } = render(tab(auth, session.staff, hasChanges));
      const goTo = (next: string) => {
        path = next;
        rerender(tab(auth, session.staff, hasChanges));
      };
      await settled();
      const dropChanges = () => {
        rerender(tab(auth, session.staff));
      };
      return { getSession, goTo, session, dropChanges };
    };
    /** Lets the read that runs come back. */
    const settled = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    const comeBack = async () => {
      fireEvent.focus(window);
      await settled();
    };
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
      // Nothing was at stake, so there is nothing to say.
      expect(toasts.error).not.toHaveBeenCalled();
    });

    it('asks once when someone else signed in, tells whoever stays, and sees the next change', async () => {
      const { getSession, session } = await openTab(true);
      const other = { ...session, staff: { ...session.staff, id: SOMEONE.id } };
      getSession.mockResolvedValue(other);
      await comeBack();
      await comeBack();
      expect(reloadPage).toHaveBeenCalledOnce();
      expect(toasts.error).toHaveBeenLastCalledWith(
        messages.en.dashboard.account.changed,
        expect.anything(),
      );
      // The first member is back: all is well, and a second change counts again.
      getSession.mockResolvedValue(session);
      await comeBack();
      expect(toasts.dismiss).toHaveBeenCalled();
      getSession.mockResolvedValue(other);
      await comeBack();
      expect(reloadPage).toHaveBeenCalledTimes(2);
    });

    it('asks once when the session ended, also when a refused save says so too', async () => {
      const { getSession } = await openTab(true);
      getSession.mockResolvedValue(null);
      await comeBack();
      act(leaveForSignIn);
      await comeBack();
      expect(loadPage).toHaveBeenCalledOnce();
      expect(toasts.error).toHaveBeenLastCalledWith(
        messages.en.dashboard.account.ended,
        expect.anything(),
      );
    });

    it('leaves after all once the unsaved text is gone', async () => {
      const { getSession, dropChanges } = await openTab(true);
      getSession.mockResolvedValue(null);
      await comeBack();
      dropChanges();
      await comeBack();
      expect(loadPage).toHaveBeenCalledTimes(2);
    });

    it('leaves a sign-out that runs to finish on its own', async () => {
      const { getSession } = await openTab();
      getSession.mockResolvedValue(null);
      setSigningOut(true);
      onTestFinished(() => {
        setSigningOut(false);
      });
      await comeBack();
      act(leaveForSignIn);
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
