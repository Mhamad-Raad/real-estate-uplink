'use client';

import { useTranslation } from 'react-i18next';
import { HouseMark } from '@/ui';

export const Brand = () => {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-3">
      <HouseMark size={32} />
      <span lang="en" dir="ltr" className="text-title-3 whitespace-nowrap">
        {t('app.name')}
      </span>
    </span>
  );
};
