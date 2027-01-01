import { DomainError } from '../../../shared/kernel/errors.ts';
import type { MediaFailure } from './media.ts';

/** Which media rule a staff write broke; screens pick words by it (`details.rule`). */
export const MEDIA_RULES = [
  'type_not_allowed',
  'file_too_large',
  'too_many_files',
  'listing_archived',
  'not_uploading',
  'upload_expired',
  'upload_incomplete',
  'not_retryable',
  'agreement_in_use',
  'panorama_in_tour',
  'photos_below_minimum',
  'photo_order_incomplete',
  'not_a_document',
] as const;
export type MediaRule = (typeof MEDIA_RULES)[number];

export class MediaRuleError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';
  readonly rule: MediaRule;

  constructor(rule: MediaRule) {
    super(`Media rule broken: ${rule}`, { rule });
    this.rule = rule;
  }
}

/**
 * The worker refuses the file itself: trying again cannot help, so the file fails at once with
 * this reason instead of being retried.
 */
export class MediaRejection extends Error {
  readonly failure: MediaFailure;

  /** `cause`: what the image library said about the file, for the log. */
  constructor(failure: MediaFailure, options?: ErrorOptions) {
    super(`Media refused: ${failure}`, options);
    this.name = 'MediaRejection';
    this.failure = failure;
  }
}
