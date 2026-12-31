import { returnPathOf, type SignInPageProps } from '@/lib/sign-in-path';
import { leaveSignInWhenSignedIn } from '@/lib/server-session';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { PasswordStep } from './password-form';

export const LoginPage = async (props: SignInPageProps) => {
  const returnTo = await returnPathOf(props);
  await leaveSignInWhenSignedIn(returnTo);
  const t = await getTranslate();
  return (
    <AuthStep title={t('dashboardAuth.title')} intro={t('dashboardAuth.intro')}>
      <PasswordStep returnTo={returnTo} />
    </AuthStep>
  );
};
