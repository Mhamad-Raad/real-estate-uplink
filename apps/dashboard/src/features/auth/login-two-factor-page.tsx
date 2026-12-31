import { requireTwoFactorSetup } from '@/lib/server-session';
import { returnPathOf, type SignInPageProps } from '@/lib/sign-in-path';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { TwoFactorSetup } from './two-factor-setup';

/** Owners and admins turn on two-factor here before anything else. */
export const LoginTwoFactorPage = async (props: SignInPageProps) => {
  const returnTo = await returnPathOf(props);
  await requireTwoFactorSetup(returnTo);
  const t = await getTranslate();
  return (
    <AuthStep title={t('dashboardAuth.setup.title')} intro={t('dashboardAuth.setup.intro')}>
      <TwoFactorSetup returnTo={returnTo} />
    </AuthStep>
  );
};
