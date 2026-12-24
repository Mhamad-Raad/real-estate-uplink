import { isUplinkApiError } from '@uplink/api-client';
import { submissionPlaceRuleCodes } from '@uplink/contracts';

const isPlaceRule = (rule: unknown) => submissionPlaceRuleCodes.some((code) => code === rule);

/**
 * Whether the server refused the submission's area, so the owner must pick another one: a place
 * rule in `details.rule`, or `NOT_FOUND` from older servers.
 */
export const isPlaceRefusal = (error: unknown): boolean => {
  if (!isUplinkApiError(error)) return false;
  if (error.code === 'NOT_FOUND') return true;
  return error.code === 'VALIDATION_FAILED' && isPlaceRule(error.details?.rule);
};
