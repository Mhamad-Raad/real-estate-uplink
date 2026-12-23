import { isUplinkApiError } from '@uplink/api-client';
import type { PublishProblem } from '@uplink/contracts';

const PROBLEMS: readonly PublishProblem[] = ['photos', 'owner_agreement'];

const isProblem = (value: unknown): value is PublishProblem =>
  PROBLEMS.some((problem) => problem === value);

/** What a refused status change says is missing, as codes (`details.missing` from the API). */
export const missingFrom = (error: unknown): PublishProblem[] => {
  if (!isUplinkApiError(error) || error.code !== 'LISTING_STATUS_INVALID') return [];
  const missing = error.details?.missing;
  return Array.isArray(missing) ? missing.filter(isProblem) : [];
};
