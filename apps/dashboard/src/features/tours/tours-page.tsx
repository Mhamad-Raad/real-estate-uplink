import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, ComingSoon } from '@/ui';

const SAMPLE_CODE = 'UPL-0001';

export const ToursPage = async () => {
  const t = await getTranslate();
  return (
    <ComingSoon title={t('dashboard.nav.tours')}>
      <Link
        href={`/tours/${encodeURIComponent(SAMPLE_CODE)}`}
        className={buttonStyles({ variant: 'secondary' })}
      >
        {t('dashboardTours.edit', { code: isolateLtr(SAMPLE_CODE) })}
      </Link>
    </ComingSoon>
  );
};
