import { expect, test } from '@playwright/test';
import { expectAccessible, setPreferenceCookies, THEMES } from './helpers';

// The sample sign-in (src/mocks/sample-auth.ts). There is no real account behind it.
const EMAIL = 'team.sample@example.com';
const PASSWORD = 'sample-password';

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
  await expect(code).toHaveValue('123456');
  await page.getByRole('button', { name: 'چوونەژوورەوە' }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test('shows field errors, tries left and the lock', async ({ page, context }) => {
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
  await expect(page.getByText('Enter your email and password first.')).toBeVisible();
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
}
