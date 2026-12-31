import { returnPathOf, type SignInPageProps } from '@/lib/sign-in-path';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { CodeStep } from './code-form';

/** The second step: the six-digit code from the authenticator app. */
export const LoginCodePage = async (props: SignInPageProps) => {
  const returnTo = await returnPathOf(props);
  const t = await getTranslate();
  return (
    <AuthStep title={t('dashboardAuth.codeTitle')} intro={t('dashboardAuth.codeIntro')}>
      <CodeStep returnTo={returnTo} />
    </AuthStep>
  );
};
