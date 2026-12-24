import type { Metadata } from 'next';
import { getTranslate } from '@/lib/translate';

const STEP_TITLES = {
  password: 'dashboardAuth.title',
  code: 'dashboardAuth.codeTitle',
  setup: 'dashboardAuth.setup.title',
  forgot: 'dashboardAuth.forgotPage.title',
  newPassword: 'dashboardAuth.newPassword.title',
} as const;

/** The browser tab title of a sign-in step. */
export const authMetadata = (step: keyof typeof STEP_TITLES) => async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t(STEP_TITLES[step]) };
};
