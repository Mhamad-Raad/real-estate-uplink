import { isUplinkApiError } from '@uplink/api-client';
import { refusedRuleOf } from '@/lib/write-error';
import type { FileProblem } from './file-check';

/** The rules the API may name for a file that these words explain; others are a plain failure. */
const RULES = ['type_not_allowed', 'file_too_large', 'too_many_files', 'listing_archived'] as const;

/** Why a file did not go up: refused before it was sent, by the API, or on the way. */
export type UploadProblem =
  | FileProblem
  | (typeof RULES)[number]
  | 'duplicate'
  | 'signed_out'
  | 'offline'
  | 'forbidden'
  | 'failed';

export const uploadProblemOf = (error: unknown): UploadProblem => {
  const rule = refusedRuleOf(error, RULES);
  if (rule !== undefined) return rule;
  if (!isUplinkApiError(error)) return 'failed';
  switch (error.code) {
    case 'UNAUTHENTICATED':
      return 'signed_out';
    case 'NETWORK':
      return 'offline';
    case 'FORBIDDEN':
      return 'forbidden';
    default:
      return 'failed';
  }
};

/** A file that is wrong stays wrong; anything else may work the next time. */
export const canTryAgain = (problem: UploadProblem) =>
  !['empty', 'type_not_allowed', 'file_too_large', 'duplicate', 'listing_archived'].includes(
    problem,
  );
