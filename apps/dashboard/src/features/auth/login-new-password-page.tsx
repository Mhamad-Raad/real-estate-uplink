import { PASSWORD_MIN_LENGTH } from '@uplink/contracts';
import { getTranslate } from '@/lib/translate';
import { AuthStep } from './auth-step';
import { NewPasswordStep } from './new-password-form';

/** Where invite and reset links lead: the same page sets a first password or a new one. */
export const LoginNewPasswordPage = async () => {
  const t = await getTranslate();
  return (
    <AuthStep
      title={t('dashboardAuth.newPassword.title')}
      intro={t('dashboardAuth.newPassword.intro', { min: PASSWORD_MIN_LENGTH })}
    >
      <NewPasswordStep />
    </AuthStep>
  );
};
