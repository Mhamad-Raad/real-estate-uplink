import { leaveSignInWhenSignedIn } from '@/lib/server-session';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { PasswordStep } from './password-form';

export const LoginPage = async () => {
  await leaveSignInWhenSignedIn();
  const t = await getTranslate();
  return (
    <AuthStep title={t('dashboardAuth.title')} intro={t('dashboardAuth.intro')}>
      <PasswordStep />
    </AuthStep>
  );
};
