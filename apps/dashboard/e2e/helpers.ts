import type { BrowserContext, Page } from '@playwright/test';

export const LOCALES = ['ckb', 'ar', 'en'] as const;
export const THEMES = ['dark', 'light'] as const;

export const setPreferenceCookies = async (
  context: BrowserContext,
  { locale, theme }: { locale?: string; theme?: string },
) => {
  const cookies = [
    ...(locale === undefined ? [] : [{ name: 'locale', value: locale }]),
    ...(theme === undefined ? [] : [{ name: 'theme', value: theme }]),
  ];
  await context.addCookies(
    cookies.map((cookie) => ({ ...cookie, domain: 'localhost', path: '/' })),
  );
};

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;
