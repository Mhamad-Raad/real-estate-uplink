import { isUplinkApiError } from '@uplink/api-client';
import {
  listingPriceProblemCodes,
  type ListingPriceProblemCode,
  listingRuleCodes,
  type ListingRuleCode,
} from '@uplink/contracts';
import { refusedRuleOf } from '@/lib/write-error';

/** What went wrong with the last save, if anything the fields do not show. */
export type SaveTrouble = 'conflict' | 'refused' | 'forbidden' | 'failed' | null;

/**
 * Words for a failed save: a conflict needs a reload, a refused house needs a fix, a role that may
 * not do it needs someone else; anything else can be tried again.
 */
export const saveTroubleOf = (error: unknown): SaveTrouble => {
  if (!isUplinkApiError(error)) return 'failed';
  switch (error.code) {
    case 'VERSION_CONFLICT':
      return 'conflict';
    case 'VALIDATION_FAILED':
    case 'LISTING_PRICE_INVALID':
      return 'refused';
    case 'FORBIDDEN':
      return 'forbidden';
    default:
      return 'failed';
  }
};

export type RefusalReason = ListingRuleCode | ListingPriceProblemCode;

const isPriceProblem = (value: unknown): value is ListingPriceProblemCode =>
  listingPriceProblemCodes.some((problem) => problem === value);

/** The rules a refused save broke, as the API named them; empty when it named none we know. */
export const refusalReasonsOf = (error: unknown): readonly RefusalReason[] => {
  const rule = refusedRuleOf(error, listingRuleCodes);
  if (rule !== undefined) return [rule];
  if (!isUplinkApiError(error) || error.code !== 'LISTING_PRICE_INVALID') return [];
  const problems = error.details?.problems;
  return Array.isArray(problems) ? problems.filter(isPriceProblem) : [];
};
