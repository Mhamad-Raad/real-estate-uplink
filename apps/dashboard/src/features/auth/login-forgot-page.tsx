import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { ForgotStep } from './forgot-form';

export const LoginForgotPage = async () => {
  const t = await getTranslate();
  return (
    <AuthStep
      title={t('dashboardAuth.forgotPage.title')}
      intro={t('dashboardAuth.forgotPage.intro')}
    >
      <ForgotStep />
    </AuthStep>
  );
};
