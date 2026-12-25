'use client';

import type { ListingStatus } from '@uplink/contracts';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/ui';

type Tone = NonNullable<ComponentProps<typeof Badge>['tone']>;

/** One fixed colour per status (DESIGN §4), so a column of badges reads at a glance. */
export const STATUS_TONE: Readonly<Record<ListingStatus, Tone>> = {
  draft: 'neutral',
  in_review: 'accent',
  rejected: 'danger',
  published: 'success',
  reserved: 'warning',
  sold: 'neutral',
  rented: 'neutral',
  archived: 'neutral',
};

export const StatusBadge = ({ status }: { readonly status: ListingStatus }) => {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]}>{t(`dashboardHouses.status.${status}`)}</Badge>;
};
