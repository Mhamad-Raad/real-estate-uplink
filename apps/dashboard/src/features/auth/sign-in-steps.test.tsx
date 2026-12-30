import { fireEvent, render, screen } from '@testing-library/react';
import { type StaffAuthApi, UplinkApiError } from '@uplink/api-client';
import { createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { StaffAuthProvider } from '@/lib/staff-auth';
import { TranslatorProvider } from '@/lib/translator-provider';
import { CodeStep } from './code-form';
import { ForgotStep } from './forgot-form';
import { NewPasswordStep } from './new-password-form';
import { PasswordStep } from './password-form';
import { TwoFactorSetup } from './two-factor-setup';

const push = vi.fn();
const loadPage = vi.fn<(path: string) => void>();
vi.mock('@/lib/load-page', () => ({
  loadPage: (path: string) => {
    loadPage(path);
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const { email, setupEmail, password, code, backupCode, resetToken } = SAMPLE_STAFF_AUTH;

const show = (ui: ReactNode, auth: StaffAuthApi = createSampleStaffAuth()) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffAuthProvider auth={auth}>{ui}</StaffAuthProvider>
    </TranslatorProvider>,
  );

const type = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const signedInAt = async (auth: StaffAuthApi, who: string) => {
  await auth.signIn({ email: who, password });
};

beforeEach(() => {
  push.mockReset();
  loadPage.mockReset();
});

describe('password step', () => {
  it('shows field errors and sends nothing when the form is wrong', async () => {
    const auth = createSampleStaffAuth();
    const signIn = vi.spyOn(auth, 'signIn');
    show(<PasswordStep />, auth);
    type('Email', 'nope');
    press('Next');
    expect(await screen.findByText('Enter a valid email.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  for (const [who, next, go] of [
    [email, '/login/code', push],
    [setupEmail, '/login/two-factor', loadPage],
  ] as const) {
    it(`leads ${who} on to ${next}`, async () => {
      show(<PasswordStep />);
      type('Email', who);
      type('Password', password);
      press('Next');
      await vi.waitFor(() => {
        expect(go).toHaveBeenCalledWith(next);
      });
    });
  }

  it('says how many tries are left and when the pause ends', async () => {
    show(<PasswordStep />);
    type('Email', email);
    for (const left of ['4 tries left', '3 tries left', '2 tries left', '1 try left']) {
      type('Password', 'wrong');
      press('Next');
      expect(await screen.findByText(new RegExp(left))).toBeTruthy();
      // A wrong password is cleared, so the next try starts fresh.
      expect(screen.getByLabelText<HTMLInputElement>('Password').value).toBe('');
    }
    type('Password', 'wrong');
    press('Next');
    expect(await screen.findByText('Too many wrong tries. Try again in 15 minutes.')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it('says so when the call fails, and reports the error', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const down = new Error('down');
    const auth = createSampleStaffAuth();
    vi.spyOn(auth, 'signIn').mockRejectedValue(down);
    show(<PasswordStep />, auth);
    type('Email', email);
    type('Password', password);
    press('Next');
    expect(await screen.findByText('Could not sign you in. Please try again.')).toBeTruthy();
    expect(report).toHaveBeenCalledWith(down);
  });

  it('leads to the password reset', () => {
    show(<PasswordStep />);
    expect(screen.getByRole('link', { name: 'Forgot your password?' }).getAttribute('href')).toBe(
      '/login/forgot',
    );
  });
});

describe('code step', () => {
  it('loads the page to come back to afresh', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, email);
    show(<CodeStep returnTo="/areas" />, auth);
    type('Six-digit code', code);
    press('Sign in');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/areas');
    });
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps Latin digits from Arabic-Indic typing and signs in', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, email);
    const verify = vi.spyOn(auth, 'verifyTwoFactor');
    show(<CodeStep />, auth);
    const input = screen.getByLabelText<HTMLInputElement>('Six-digit code');
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('dir')).toBe('ltr');
    type('Six-digit code', '١٢٣ ٤٥٦');
    expect(input.value).toBe(code);
    press('Sign in');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/overview');
    });
    expect(verify).toHaveBeenCalledWith({ method: 'totp', code });
  });

  it('takes a backup code for a lost phone', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, email);
    show(<CodeStep />, auth);
    press('Use a backup code');
    type('Backup code', '123456');
    press('Sign in');
    expect(await screen.findByText('A backup code looks like ABCDE-12345.')).toBeTruthy();
    type('Backup code', backupCode);
    press('Sign in');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/overview');
    });
  });

  it('without the password step, says the step is over and leads back', async () => {
    show(<CodeStep />);
    type('Six-digit code', code);
    press('Sign in');
    expect(await screen.findByText('This step timed out. Start again.')).toBeTruthy();
    expect(screen.queryByLabelText('Six-digit code')).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to email and password' })).toBeTruthy();
  });

  it('hides the field once too many codes were wrong', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, email);
    show(<CodeStep />, auth);
    for (const left of ['4 tries left', '3 tries left', '2 tries left', '1 try left']) {
      type('Six-digit code', '000000');
      press('Sign in');
      expect(await screen.findByText(new RegExp(left))).toBeTruthy();
    }
    type('Six-digit code', '000000');
    press('Sign in');
    expect(await screen.findByText('Too many wrong codes. Start again.')).toBeTruthy();
    expect(screen.queryByLabelText('Six-digit code')).toBeNull();
  });
});

describe('two-factor setup', () => {
  it('asks the password, shows the QR code, key and backup codes, then turns it on', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, setupEmail);
    show(<TwoFactorSetup />, auth);
    type('Password', 'wrong');
    press('Start');
    expect(await screen.findByText('The password is wrong.')).toBeTruthy();
    type('Password', password);
    press('Start');
    expect(
      await screen.findByRole('img', { name: 'QR code for your authenticator app' }),
    ).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Scan this QR code with your authenticator app.' }),
    );
    expect(screen.getByRole('heading', { name: 'Your backup codes' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
    type('Six-digit code', '000000');
    press('Turn on');
    expect(await screen.findByRole('alert')).toBeTruthy();
    type('Six-digit code', code);
    press('Turn on');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/overview');
    });
    expect((await auth.getSession())?.staff.hasTotp).toBe(true);
  });

  it('sends the member back to sign-in when the session ended meanwhile', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, setupEmail);
    show(<TwoFactorSetup />, auth);
    type('Password', password);
    press('Start');
    await screen.findByRole('img', { name: 'QR code for your authenticator app' });
    vi.spyOn(auth, 'confirmTwoFactor').mockRejectedValue(
      new UplinkApiError('UNAUTHENTICATED', 'Sign in'),
    );
    type('Six-digit code', code);
    press('Turn on');
    expect(await screen.findByRole('link', { name: 'Back to email and password' })).toBeTruthy();
    expect(screen.queryByLabelText('Six-digit code')).toBeNull();
  });
});

describe('two-factor setup that is already done', () => {
  const alreadyOn = new UplinkApiError('TWO_FACTOR_ALREADY_ENABLED', 'Two-factor is on.');

  it('goes on when the first code was taken but its answer was lost', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, setupEmail);
    show(<TwoFactorSetup />, auth);
    type('Password', password);
    press('Start');
    await screen.findByRole('img', { name: 'QR code for your authenticator app' });
    vi.spyOn(auth, 'confirmTwoFactor').mockRejectedValue(alreadyOn);
    type('Six-digit code', code);
    press('Turn on');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/overview');
    });
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  it('goes on from the password when another tab turned it on', async () => {
    const auth = createSampleStaffAuth();
    await signedInAt(auth, setupEmail);
    show(<TwoFactorSetup />, auth);
    vi.spyOn(auth, 'startTwoFactor').mockRejectedValue(alreadyOn);
    type('Password', password);
    press('Start');
    await vi.waitFor(() => {
      expect(loadPage).toHaveBeenCalledWith('/overview');
    });
    expect(screen.getByRole('alert').textContent).toBe('');
  });
});

describe('password reset', () => {
  it('says the same for any email', async () => {
    show(<ForgotStep />);
    type('Email', 'stranger@example.com');
    press('Send the link');
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText(/a link is on its way/)).toBeTruthy();
  });

  it('sets a new password from the link once', async () => {
    window.location.hash = `#token=${resetToken}`;
    onTestFinished(() => {
      window.location.hash = '';
    });
    show(<NewPasswordStep />);
    expect(window.location.hash).toBe('');
    type('New password', 'short');
    type('New password again', 'short');
    press('Save the password');
    expect(await screen.findByText('Use at least 12 characters.')).toBeTruthy();
    type('New password', 'a long new pass phrase');
    type('New password again', 'a long new pass phrase');
    press('Save the password');
    expect(await screen.findByText('Your password is saved. Sign in with it now.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeTruthy();
  });

  it('says what is wrong with the link', async () => {
    window.location.hash = '#token=nope';
    onTestFinished(() => {
      window.location.hash = '';
    });
    show(<NewPasswordStep />);
    expect(await screen.findByText(/This link is wrong, used or expired/)).toBeTruthy();
  });

  it('asks for the link when the address has none', async () => {
    window.location.hash = '';
    show(<NewPasswordStep />);
    expect(await screen.findByText('Open this page from the link in your email.')).toBeTruthy();
  });

  it('refuses a used link from the API', async () => {
    window.location.hash = `#token=${resetToken}`;
    onTestFinished(() => {
      window.location.hash = '';
    });
    const auth = createSampleStaffAuth();
    vi.spyOn(auth, 'resetPassword').mockRejectedValue(
      new UplinkApiError('RESET_TOKEN_INVALID', 'used'),
    );
    show(<NewPasswordStep />, auth);
    type('New password', 'a long new pass phrase');
    type('New password again', 'a long new pass phrase');
    press('Save the password');
    expect(await screen.findByText(/This link is wrong, used or expired/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toBeTruthy();
  });
});
