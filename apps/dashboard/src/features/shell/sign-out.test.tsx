import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UplinkApiError } from '@uplink/api-client';
import { createSampleStaffAuth } from '@uplink/api-client/sample';
import { messages } from '@uplink/i18n/messages';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { TranslatorProvider } from '@/lib/translator-provider';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { Menu } from '@/ui';
import { SignOutItem } from './sign-out';

const loadPage = vi.fn<(path: string) => void>();
vi.mock('@/lib/load-page', () => ({
  loadPage: (path: string) => {
    loadPage(path);
  },
}));

const confirm = vi.fn<() => boolean>();
beforeEach(() => {
  vi.stubGlobal('confirm', confirm);
});
afterEach(() => {
  vi.unstubAllGlobals();
  confirm.mockReset();
  loadPage.mockReset();
});

const Page = ({ hasChanges }: { readonly hasChanges: boolean }) => {
  useLeaveGuard(hasChanges);
  return (
    <Menu trigger={<button type="button">Account</button>}>
      <SignOutItem />
    </Menu>
  );
};

const signOutFrom = (hasChanges: boolean, failure?: UplinkApiError) => {
  const auth = createSampleStaffAuth();
  const signOut = vi.spyOn(auth, 'signOut');
  if (failure) signOut.mockRejectedValue(failure);
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffAuthProvider auth={auth}>
        <Page hasChanges={hasChanges} />
      </StaffAuthProvider>
    </TranslatorProvider>,
  );
  fireEvent.keyDown(screen.getByRole('button', { name: 'Account' }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
  return signOut;
};
/** Whether the browser would ask on leaving now. */
const browserAsks = () => {
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  return unload.defaultPrevented;
};

describe('signing out with unsaved changes', () => {
  it('asks first, and keeps the session when the answer is no', () => {
    confirm.mockReturnValue(false);
    const signOut = signOutFrom(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(signOut).not.toHaveBeenCalled();
    expect(browserAsks()).toBe(true);
  });

  it('leaves without a second question when the answer is yes', async () => {
    confirm.mockReturnValue(true);
    signOutFrom(true);
    await waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/login');
    });
    expect(confirm).toHaveBeenCalledOnce();
    expect(browserAsks()).toBe(false);
  });

  it('still guards the changes when signing out fails', async () => {
    confirm.mockReturnValue(true);
    const signOut = signOutFrom(true, new UplinkApiError('INTERNAL', 'down'));
    await expect(signOut.mock.results[0]?.value).rejects.toThrow('down');
    expect(loadPage).not.toHaveBeenCalled();
    expect(browserAsks()).toBe(true);
  });

  it('asks nothing without changes', async () => {
    signOutFrom(false);
    await waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/login');
    });
    expect(confirm).not.toHaveBeenCalled();
  });
});
