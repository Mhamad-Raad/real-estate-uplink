import { fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, useEffect } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { messages } from '@uplink/i18n/messages';
import { CodeStep } from './code-form';
import { PasswordStep } from './password-form';
import { SignInProvider, useSignIn } from './sign-in-context';
import type { SignInPort } from './sign-in-port';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const port = (overrides: Partial<SignInPort> = {}): SignInPort => ({
  signInWithPassword: () => Promise.resolve({ kind: 'code_needed', challengeId: 'c1' }),
  verifyCode: () => Promise.resolve({ kind: 'signed_in' }),
  ...overrides,
});

const Seed = ({ challengeId, children }: { challengeId: string; children: ReactNode }) => {
  const { challengeId: current, setChallengeId } = useSignIn();
  useEffect(() => {
    setChallengeId(challengeId);
  }, [challengeId, setChallengeId]);
  return current === undefined ? null : children;
};

const show = (ui: ReactNode, signIn: SignInPort) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <SignInProvider port={signIn}>{ui}</SignInProvider>
    </TranslatorProvider>,
  );

const type = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

describe('password step', () => {
  beforeEach(() => {
    push.mockReset();
  });

  it('shows field errors and sends nothing when the form is wrong', async () => {
    const signInWithPassword = vi.fn(port().signInWithPassword);
    show(<PasswordStep />, port({ signInWithPassword }));
    type('Email', 'nope');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Enter a valid email.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('goes on to the code step with the right details', async () => {
    show(<PasswordStep />, port());
    type('Email', 'team.sample@example.com');
    type('Password', 'secret');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await vi.waitFor(() => {
      expect(push).toHaveBeenCalledWith('/login/code');
    });
  });

  it('says how many tries are left and when a lock ends', async () => {
    const until = new Date(Date.now() + 15 * 60_000);
    const signInWithPassword = vi
      .fn<SignInPort['signInWithPassword']>()
      .mockResolvedValueOnce({ kind: 'wrong_details', triesLeft: 1 })
      .mockResolvedValueOnce({ kind: 'locked', until });
    show(<PasswordStep />, port({ signInWithPassword }));
    type('Email', 'team.sample@example.com');
    type('Password', 'wrong');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('The email or password is wrong. 1 try left.')).toBeTruthy();
    // A wrong password is cleared, so the next try starts fresh.
    expect(screen.getByLabelText<HTMLInputElement>('Password').value).toBe('');
    type('Password', 'wrong again');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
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
    show(<PasswordStep />, port({ signInWithPassword: () => Promise.reject(down) }));
    type('Email', 'team.sample@example.com');
    type('Password', 'secret');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Could not sign you in. Please try again.')).toBeTruthy();
    expect(report).toHaveBeenCalledWith(down);
  });
});

describe('code step', () => {
  beforeEach(() => {
    push.mockReset();
  });

  it('offers only the way back without a challenge', () => {
    show(<CodeStep />, port());
    expect(screen.getByText('Enter your email and password first.')).toBeTruthy();
    expect(screen.queryByLabelText('Six-digit code')).toBeNull();
  });

  it('keeps Latin digits from Arabic-Indic typing and signs in', async () => {
    const verifyCode = vi.fn(port().verifyCode);
    show(
      <Seed challengeId="c1">
        <CodeStep />
      </Seed>,
      port({ verifyCode }),
    );
    const input = await screen.findByLabelText('Six-digit code');
    expect(input.getAttribute('autocomplete')).toBe('one-time-code');
    expect(input.getAttribute('dir')).toBe('ltr');
    type('Six-digit code', '١٢٣ ٤٥٦');
    expect((input as HTMLInputElement).value).toBe('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await vi.waitFor(() => {
      expect(push).toHaveBeenCalledWith('/overview');
    });
    expect(verifyCode).toHaveBeenCalledWith({ challengeId: 'c1', code: '123456' });
  });

  it('hides the field once the step is over', async () => {
    show(
      <Seed challengeId="c1">
        <CodeStep />
      </Seed>,
      port({ verifyCode: () => Promise.resolve({ kind: 'too_many_tries' }) }),
    );
    await screen.findByLabelText('Six-digit code');
    type('Six-digit code', '000000');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Too many wrong codes. Start again.')).toBeTruthy();
    expect(screen.queryByLabelText('Six-digit code')).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to email and password' })).toBeTruthy();
  });
});
