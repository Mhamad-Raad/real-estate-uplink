'use client';

import { useTranslation } from 'react-i18next';
import { EmptyState, PageHeader } from '@/ui';
import type { NavKey } from './nav-items';

/** Stands in for a section until its iteration builds it. */
export const ComingSoon = ({ section }: { readonly section: NavKey }) => {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t(`dashboard.nav.${section}`)} />
      <EmptyState title={t('dashboard.soon.title')} body={t('dashboard.soon.body')} />
    </>
  );
};
