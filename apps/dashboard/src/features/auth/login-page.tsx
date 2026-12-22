import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, ComingSoon } from '@/ui';

export const LoginPage = async () => {
  const t = await getTranslate();
  return (
    <ComingSoon title={t('dashboardAuth.title')}>
      <Link href="/login/code" className={buttonStyles({ variant: 'secondary' })}>
        {t('dashboardAuth.next')}
      </Link>
    </ComingSoon>
  );
};
