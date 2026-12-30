import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * Every test fails when the browser reports a breach of the content policy on any page it opened,
 * whatever else it checks. A test that breaks the policy on purpose takes the reports out of the
 * list.
 */
export const test = base.extend<{ readonly policyErrors: string[] }>({
  policyErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on('console', (message) => {
        if (!/Content Security Policy/i.test(message.text())) return;
        errors.push(`${message.page()?.url() ?? 'a worker'}: ${message.text()}`);
      });
      await use(errors);
      base.expect(errors, 'the browser reports no breach of the content policy').toEqual([]);
    },
    { auto: true },
  ],
});
