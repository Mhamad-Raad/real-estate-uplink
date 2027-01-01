'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { signInPath } from '@/lib/sign-in-path';
import { buttonStyles, cn } from '@/ui';

/** Back to the first sign-in step. */
export const BackToSignIn = ({
  label,
  returnTo,
}: {
  readonly label?: 'back' | 'toSignIn';
  readonly returnTo?: Route | undefined;
}) => {
  const { t } = useTranslation();
  return (
    <Link href={signInPath(returnTo)} className={buttonStyles({ variant: 'secondary' })}>
      {label === 'toSignIn' ? t('dashboardAuth.newPassword.toSignIn') : t('dashboardAuth.back')}
    </Link>
  );
};

/** To the password reset request. */
export const ForgotLink = () => {
  const { t } = useTranslation();
  return (
    <Link
      href="/login/forgot"
      className={cn(
        'inline-flex min-h-11 items-center self-center text-body text-accent underline-offset-4',
        'hover:underline focus-visible:underline',
      )}
    >
      {t('dashboardAuth.forgot')}
    </Link>
  );
};
