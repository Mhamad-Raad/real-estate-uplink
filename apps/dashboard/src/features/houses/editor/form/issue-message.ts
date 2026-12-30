import { factProblemCodes, listingProblemCodes, priceProblemCodes } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import type { TFunction } from 'i18next';
import type { z } from 'zod';
import { EMPTY_NUMBER } from './parse-input';

type Issue = z.core.$ZodIssue;

const PROBLEMS = [...priceProblemCodes, ...factProblemCodes, ...listingProblemCodes] as const;
type Problem = (typeof PROBLEMS)[number];

const isProblem = (value: unknown): value is Problem =>
  PROBLEMS.some((problem) => problem === value);

/** Money fields hold amounts in the smallest unit, so their limits are not shown as numbers. */
const MONEY_FIELDS = new Set(['official', 'ours', 'downPayment', 'monthlyPayment', 'deposit']);

const isMoney = (path: readonly PropertyKey[]) =>
  path[0] === 'price' && MONEY_FIELDS.has(String(path.at(-1)));

const problemOf = (issue: Issue): Problem | undefined => {
  if (issue.code !== 'custom') return undefined;
  const problem: unknown = issue.params?.problem;
  return isProblem(problem) ? problem : undefined;
};

const typeMessage = (issue: Issue, t: TFunction, money: boolean) => {
  if (issue.input === undefined || issue.input === null || issue.input === EMPTY_NUMBER) {
    return t('dashboardHouses.errors.required');
  }
  if (money) return t('dashboardHouses.errors.amount');
  if (typeof issue.input === 'number' && !Number.isNaN(issue.input)) {
    return t('dashboardHouses.errors.wholeNumber');
  }
  return t('dashboardHouses.errors.number');
};

/**
 * The words for one broken rule. The contracts' messages are English, for logs; screens choose
 * words by the issue's code, its limits and the rule code the contracts attach.
 */
export const issueMessage = (issue: Issue, t: TFunction): string => {
  const problem = problemOf(issue);
  if (problem !== undefined) return t(`dashboardHouses.errors.${problem}`);
  const money = isMoney(issue.path);
  const isPhone = issue.path.at(-1) === 'phone';
  switch (issue.code) {
    case 'invalid_type':
      return typeMessage(issue, t, money);
    case 'too_small':
      if (issue.origin === 'string' || issue.origin === 'array') {
        return t('dashboardHouses.errors.required');
      }
      return money
        ? t('dashboardHouses.errors.amount')
        : t('dashboardHouses.errors.min', { min: formatNumber(Number(issue.minimum)) });
    case 'too_big':
      if (issue.origin === 'string') {
        return t('dashboardHouses.errors.tooLong', { max: formatNumber(Number(issue.maximum)) });
      }
      return money
        ? t('dashboardHouses.errors.amountTooBig')
        : t('dashboardHouses.errors.max', { max: formatNumber(Number(issue.maximum)) });
    case 'invalid_format':
      if (issue.input === '') return t('dashboardHouses.errors.required');
      return isPhone ? t('dashboardHouses.errors.phone') : t('dashboardHouses.errors.invalid');
    case 'custom':
      if (isPhone) return t('dashboardHouses.errors.phone');
      return typeof issue.input === 'string'
        ? t('dashboardHouses.errors.unsafeText')
        : t('dashboardHouses.errors.invalid');
    case 'invalid_value':
    case 'invalid_union':
    case 'invalid_key':
    case 'invalid_element':
    case 'unrecognized_keys':
    case 'not_multiple_of':
      return t('dashboardHouses.errors.invalid');
  }
};
