import { isUplinkApiError } from '@uplink/api-client';
import { type PublishProblem, publishProblemCodes } from '@uplink/contracts';

const isProblem = (value: unknown): value is PublishProblem =>
  publishProblemCodes.some((problem) => problem === value);

/** What a refused status change says is missing, as codes (`details.missing` from the API). */
export const missingFrom = (error: unknown): PublishProblem[] => {
  if (!isUplinkApiError(error) || error.code !== 'LISTING_STATUS_INVALID') return [];
  const missing = error.details?.missing;
  return Array.isArray(missing) ? missing.filter(isProblem) : [];
};
