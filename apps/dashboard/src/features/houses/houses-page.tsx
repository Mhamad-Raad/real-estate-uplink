import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, ComingSoon } from '@/ui';
import { houseHref } from './editor-tabs';

const SAMPLE_CODE = 'UPL-0001';

export const HousesPage = async () => {
  const t = await getTranslate();
  return (
    <ComingSoon title={t('dashboard.nav.houses')}>
      <Link href={houseHref(SAMPLE_CODE)} className={buttonStyles({ variant: 'secondary' })}>
        {t('dashboardHouses.edit', { code: isolateLtr(SAMPLE_CODE) })}
      </Link>
    </ComingSoon>
  );
};
