import AxeBuilder from '@axe-core/playwright';
import { expect, type BrowserContext, type Page } from '@playwright/test';

export { LOCALES } from '@uplink/i18n';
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

export const expectAccessible = async (page: Page, { isMenuOpen = false } = {}) => {
  // Contrast is only fair once fade-ins and slides have finished (loaders loop forever, so skip those).
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== 'running' ||
          animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY,
      ),
  );
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']);
  // An open menu hides the page behind it from screen readers and keeps focus inside itself, so the
  // hidden links there cannot take focus; axe cannot see the trap and flags them anyway. Dialogs and
  // sheets keep the rule, so a lost focus trap there still fails.
  const scan = await (isMenuOpen ? builder.disableRules(['aria-hidden-focus']) : builder).analyze();
  expect(
    scan.violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
    ),
  ).toEqual([]);
};

type SampleSetup = NonNullable<Window['uplinkSampleSetup']>;

/** Starts the page's sample API slow or failing (see `src/mocks/sample-api-provider.tsx`). */
export const setUpSample = async (page: Page, setup: SampleSetup) => {
  await page.addInitScript((value: SampleSetup) => {
    window.uplinkSampleSetup = value;
  }, setup);
};

/** Changes the sample API's failure switch on an open page, as when the network comes back. */
export const setSampleFailure = async (page: Page, failure: SampleSetup['failure'] = null) => {
  await page.evaluate((code) => {
    window.uplinkSampleControls?.setFailure(code ?? null);
  }, failure);
};
