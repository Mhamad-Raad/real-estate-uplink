import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, ComingSoon } from '@/ui';

/** The second step: the six-digit code from the authenticator app. */
export const LoginCodePage = async () => {
  const t = await getTranslate();
  return (
    <ComingSoon title={t('dashboardAuth.codeTitle')}>
      <Link href="/overview" className={buttonStyles({ variant: 'secondary' })}>
        {t('dashboardAuth.title')}
      </Link>
    </ComingSoon>
  );
};
