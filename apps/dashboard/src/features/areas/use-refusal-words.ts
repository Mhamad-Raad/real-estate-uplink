'use client';

import { areaRuleCodes } from '@uplink/contracts';
import { useTranslation } from 'react-i18next';
import { refusedRuleOf, writeErrorOf } from '@/lib/write-error';

/** Says why the API refused an area write; undefined when it was not refused but failed. */
export const useRefusalWords = () => {
  const { t } = useTranslation();
  return (error: unknown) => {
    const rule = refusedRuleOf(error, areaRuleCodes);
    if (rule !== undefined) return t(`dashboardAreas.rules.${rule}`);
    return writeErrorOf(error) === 'invalid' ? t('dashboardAreas.problems.invalid') : undefined;
  };
};
