'use client';

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from './message-state';
import { PageHeader } from './page-header';

/** Holds the place of a page until its feature builds it. `children` are the links onward. */
export const ComingSoon = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children?: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={title} />
      <EmptyState
        title={t('dashboard.soon.title')}
        body={t('dashboard.soon.body')}
        action={children}
      />
    </>
  );
};
