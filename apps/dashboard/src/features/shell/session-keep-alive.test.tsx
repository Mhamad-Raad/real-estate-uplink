import { render } from '@testing-library/react';
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { SessionKeepAlive } from './session-keep-alive';

const loadPage = vi.fn<(path: string) => void>();
vi.mock('@/lib/load-page', () => ({
  loadPage: (path: string) => {
    loadPage(path);
  },
}));

const show = (auth = createSampleStaffAuth()) =>
  render(
    <StaffAuthProvider auth={auth}>
      <SessionKeepAlive />
    </StaffAuthProvider>,
  );

beforeEach(() => {
  loadPage.mockReset();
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
});
