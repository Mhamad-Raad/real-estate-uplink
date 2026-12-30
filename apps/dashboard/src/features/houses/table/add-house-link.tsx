'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { buttonStyles } from '@/ui';

/** Opens the new house form; only for roles that may add one. */
export const AddHouseLink = () => {
  const { t } = useTranslation();
  if (!useCan('editHouses')) return null;
  return (
    <Link href="/houses/new" className={buttonStyles()}>
      <Plus aria-hidden className="size-4" />
      {t('dashboardHouses.new.button')}
    </Link>
  );
};
