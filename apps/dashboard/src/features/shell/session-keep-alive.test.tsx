import { fireEvent, render } from '@testing-library/react';
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { SESSION_READ_INTERVAL_MS, SessionKeepAlive } from './session-keep-alive';

const loadPage = vi.fn<(path: string) => void>();
vi.mock('@/lib/load-page', () => ({
  loadPage: (path: string) => {
    loadPage(path);
  },
}));

let path = '/overview';
vi.mock('next/navigation', () => ({ usePathname: () => path }));

const show = (auth = createSampleStaffAuth()) =>
  render(
    <StaffAuthProvider auth={auth}>
      <SessionKeepAlive />
    </StaffAuthProvider>,
  );

beforeEach(() => {
  loadPage.mockReset();
  path = '/overview';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SessionKeepAlive', () => {
  it('reads the session once from the browser and stays when it is live', async () => {
    const auth = createSampleStaffAuth();
    const { email, password, code } = SAMPLE_STAFF_AUTH;
    await auth.signIn({ email, password });
    await auth.verifyTwoFactor({ method: 'totp', code });
    const getSession = vi.spyOn(auth, 'getSession');
    const { rerender } = show(auth);
    rerender(
      <StaffAuthProvider auth={auth}>
        <SessionKeepAlive />
      </StaffAuthProvider>,
    );
    await vi.waitFor(() => {
      expect(getSession).toHaveBeenCalledTimes(1);
    });
    await getSession.mock.results[0]?.value;
    expect(loadPage).not.toHaveBeenCalled();
  });

  it('sends a member whose session ended to sign-in', async () => {
    show();
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/login');
    });
  });

  describe('in a tab that stays open', () => {
    const openTab = async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const auth = createSampleStaffAuth();
      const { email, password, code } = SAMPLE_STAFF_AUTH;
      await auth.signIn({ email, password });
      const { session } = await auth.verifyTwoFactor({ method: 'totp', code });
      const getSession = vi.spyOn(auth, 'getSession').mockResolvedValue(session);
      const { rerender } = show(auth);
      const goTo = (next: string) => {
        path = next;
        rerender(
          <StaffAuthProvider auth={auth}>
            <SessionKeepAlive />
          </StaffAuthProvider>,
        );
      };
      return { getSession, goTo };
    };
    const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

    it('reads it again on focus, at most once in the interval', async () => {
      const { getSession } = await openTab();
      fireEvent.focus(window);
      expect(getSession).toHaveBeenCalledTimes(1);
      wait(SESSION_READ_INTERVAL_MS);
      fireEvent.focus(window);
      fireEvent.focus(window);
      expect(getSession).toHaveBeenCalledTimes(2);
    });

    it('reads it again when the member opens another page', async () => {
      const { getSession, goTo } = await openTab();
      goTo('/areas');
      expect(getSession).toHaveBeenCalledTimes(1);
      wait(SESSION_READ_INTERVAL_MS);
      goTo('/houses');
      expect(getSession).toHaveBeenCalledTimes(2);
    });

    it('tries again on the next focus after a read that failed', async () => {
      const reported = vi.fn();
      vi.stubGlobal('reportError', reported);
      onTestFinished(() => {
        vi.unstubAllGlobals();
      });
      const { getSession } = await openTab();
      wait(SESSION_READ_INTERVAL_MS);
      getSession.mockRejectedValueOnce(new Error('offline'));
      fireEvent.focus(window);
      await vi.waitFor(() => {
        expect(reported).toHaveBeenCalledTimes(1);
      });
      fireEvent.focus(window);
      expect(getSession).toHaveBeenCalledTimes(3);
      expect(loadPage).not.toHaveBeenCalled();
    });
  });
});
