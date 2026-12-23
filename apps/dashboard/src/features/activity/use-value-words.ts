'use client';

import {
  type ActivityEntity,
  leadStatusSchema,
  listingStatusSchema,
  staffRoleSchema,
  submissionStatusSchema,
  tourStatusSchema,
} from '@uplink/contracts';
import { formatMoney, formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useMembers } from '@/lib/directory';
import { useLocale } from '@/lib/use-locale';
import type { ValueWords } from './change-words';

/** The words for stored codes in one record's changes: its statuses, and team roles. */
const useCodeWords = (entity: ActivityEntity) => {
  const { t } = useTranslation();
  const status = (value: string) => {
    switch (entity) {
      case 'lead': {
        const parsed = leadStatusSchema.safeParse(value);
        return parsed.success ? t(`dashboardLeads.statuses.${parsed.data}`) : undefined;
      }
      case 'submission': {
        const parsed = submissionStatusSchema.safeParse(value);
        return parsed.success ? t(`dashboardSubmissions.statuses.${parsed.data}`) : undefined;
      }
      case 'tour': {
        const parsed = tourStatusSchema.safeParse(value);
        return parsed.success ? t(`dashboardTours.status.${parsed.data}`) : undefined;
      }
      case 'listing': {
        const parsed = listingStatusSchema.safeParse(value);
        return parsed.success ? t(`dashboardActivity.listingStatuses.${parsed.data}`) : undefined;
      }
      case 'home_section':
      case 'area':
      case 'staff':
      case 'settings':
        return undefined;
    }
  };
  return (field: string, value: string) => {
    if (field === 'status') return status(value);
    if (field !== 'role') return undefined;
    const role = staffRoleSchema.safeParse(value);
    return role.success ? t(`dashboardTeam.roles.${role.data}`) : undefined;
  };
};

/** How the values of one record's changes read on the page. */
export const useValueWords = (entity: ActivityEntity): ValueWords => {
  const { t } = useTranslation();
  const locale = useLocale();
  const { nameOf } = useMembers();
  return {
    nothing: t('dashboardActivity.nothing'),
    yes: t('dashboardActivity.yes'),
    no: t('dashboardActivity.no'),
    number: formatNumber,
    money: (money) => formatMoney(money, locale),
    code: useCodeWords(entity),
    memberName: (id) => nameOf(id),
  };
};
