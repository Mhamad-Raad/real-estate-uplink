import type { Page } from '@playwright/test';
import { answerLeaveQuestion, expectAccessible, setPreferenceCookies, THEMES } from './helpers';
import { expect, test } from './test';

// The sample sign-in (createSampleStaffAuth in packages/api-client). No real account is behind it.
const EMAIL = 'team.sample@example.com';
const SETUP_EMAIL = 'setup.sample@example.com';
const PASSWORD = 'sample-password';
const CODE = '123456';
const BACKUP_CODE = 'SAMPL-00001';
const RESET_TOKEN = 'sample-reset-token-0000000000000000';

const passwordStep = async (page: Page, email: string, at = '/login') => {
  await page.goto(at);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Next' }).click();
};

test('signs in with the password and the code, in Kurdish', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'ckb' });
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'چوونەژوورەوە' })).toBeVisible();
  await page.getByLabel('ئیمەیڵ').fill(EMAIL);
  await page.getByLabel('وشەی نهێنی').fill(PASSWORD);
  await page.getByRole('button', { name: 'دواتر' }).click();
  await expect(page).toHaveURL(/\/login\/code$/);
  const code = page.getByLabel('کۆدی شەش ژمارەیی');
  await expect(code).toHaveAttribute('dir', 'ltr');
  // Kurdish keyboards type Arabic-Indic digits; the field keeps 0–9.
  await code.fill('١٢٣٤٥٦');
  await expect(code).toHaveValue(CODE);
  await page.getByRole('button', { name: 'چوونەژوورەوە' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('shows field errors, tries left and the pause', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Enter a valid email.')).toBeVisible();
  await expect(page.getByText('Enter your password.')).toBeVisible();
  await page.getByLabel('Email').fill(EMAIL);
  // A wrong try clears the password, so each try types it again.
  for (const left of ['4 tries left', '3 tries left', '2 tries left', '1 try left']) {
    await page.getByLabel('Password').fill('wrong');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('alert').filter({ hasText: left })).toBeVisible();
  }
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Too many wrong tries. Try again in 15 minutes.')).toBeVisible();
});

test('the code step without a password step only leads back', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/login/code');
  await page.getByLabel('Six-digit code').fill(CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('This step timed out. Start again.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to email and password' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a wrong code says how many tries are left', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'ar' });
  await page.goto('/login');
  await page.getByLabel('البريد الإلكتروني').fill(EMAIL);
  await page.getByLabel('كلمة المرور').fill(PASSWORD);
  await page.getByRole('button', { name: 'التالي' }).click();
  await page.getByLabel('رمز من ستة أرقام').fill('000000');
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByText('الرمز غير صحيح. بقيت 4 محاولات.')).toBeVisible();
});

test('a backup code signs in once', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await passwordStep(page, EMAIL);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(BACKUP_CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('an owner without two-factor turns it on before anything else', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await passwordStep(page, SETUP_EMAIL);
  await expect(page).toHaveURL(/\/login\/two-factor$/);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your backup codes' })).toBeVisible();
  await page.getByLabel('Six-digit code').fill(CODE);
  await page.getByRole('button', { name: 'Turn on' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('asks for a password link and sets a new password from it', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page).toHaveURL(/\/login\/forgot$/);
  await page.getByLabel('Email').fill('stranger@example.com');
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'a link is on its way' })).toBeVisible();

  await page.goto(`/login/password#token=${RESET_TOKEN}`);
  await page.getByLabel('New password', { exact: true }).fill('a long new pass phrase');
  await page.getByLabel('New password again').fill('a long new pass phrase');
  await page.getByRole('button', { name: 'Save the password' }).click();
  await expect(page.getByText('Your password is saved. Sign in with it now.')).toBeVisible();
  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('the password page without its link says where to find it', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/login/password');
  await expect(page.getByText('Open this page from the link in your email.')).toBeVisible();
});

test('signs out from the account menu', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/overview');
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

for (const theme of THEMES) {
  test(`sign-in errors in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/login');
    await page.getByLabel('ئیمەیڵ').fill(EMAIL);
    await page.getByLabel('وشەی نهێنی').fill('wrong');
    await page.getByRole('button', { name: 'دواتر' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expectAccessible(page);
  });

  test(`two-factor setup in ckb, ${theme}: accessible`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'ckb', theme });
    await page.goto('/login');
    await page.getByLabel('ئیمەیڵ').fill(SETUP_EMAIL);
    await page.getByLabel('وشەی نهێنی').fill(PASSWORD);
    await page.getByRole('button', { name: 'دواتر' }).click();
    await expect(page).toHaveURL(/\/login\/two-factor$/);
    await page.getByLabel('وشەی نهێنی').fill(PASSWORD);
    await page.getByRole('button', { name: 'دەست پێ بکە' }).click();
    await expect(page.getByRole('img', { name: 'کۆدی QR بۆ ئەپی ناسینەوەکەت' })).toBeVisible();
    await expectAccessible(page);
  });
}

test('signing out with unsaved changes asks before the session ends', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await page.goto('/houses/UPL-0001/translations');
  const field = page.getByRole('main').getByRole('textbox').first();
  await field.fill('Not saved yet');
  const signOut = async () => {
    await page.getByRole('button', { name: 'Your account' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
  };
  await answerLeaveQuestion(page, 'stay', signOut);
  await expect(field).toHaveValue('Not saved yet');
  await expect(page).toHaveURL(/\/translations$/);
  // A yes is asked for once: a second question would keep the page here.
  await answerLeaveQuestion(page, 'leave', signOut);
  await expect(page).toHaveURL(/\/login$/);
});

test('sign-in goes back to the page the session ended on', async ({ page, context }) => {
  await setPreferenceCookies(context, { locale: 'en' });
  await passwordStep(page, EMAIL, '/login?from=%2Fhouses%3Fstatus%3Dpublished');
  await page.getByLabel('Six-digit code').fill(CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/houses\?status=published$/);
});

for (const from of [
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  '/.//evil.example',
]) {
  test(`sign-in never goes on to another site: ${from}`, async ({ page, context }) => {
    await setPreferenceCookies(context, { locale: 'en' });
    await passwordStep(page, EMAIL, `/login?from=${encodeURIComponent(from)}`);
    await expect(page).toHaveURL(/\/login\/code$/);
    await page.goto(`/login/code?from=${encodeURIComponent(from)}`);
    await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/login');
  });
}
