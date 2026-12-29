import { requireTwoFactorSetup } from '@/lib/server-session';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { TwoFactorSetup } from './two-factor-setup';

/** Owners and admins turn on two-factor here before anything else. */
export const LoginTwoFactorPage = async () => {
  await requireTwoFactorSetup();
  const t = await getTranslate();
  return (
    <AuthStep title={t('dashboardAuth.setup.title')} intro={t('dashboardAuth.setup.intro')}>
      <TwoFactorSetup />
    </AuthStep>
  );
};
