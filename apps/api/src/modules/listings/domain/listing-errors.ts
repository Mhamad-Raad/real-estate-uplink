import { DomainError } from '../../../shared/kernel/errors.ts';
import type { ListingStatus } from './vocabulary.ts';

/**
 * Which rule a house write broke, beside the price and status rules; screens pick words by it.
 * `vocabulary.test.ts` checks every code is in the contracts.
 */
export const LISTING_RULES = [
  'floor_number_not_apartment',
  'land_on_apartment',
  'bedrooms_missing',
  'bathrooms_missing',
  'fact_out_of_range',
  'feature_twice',
  'title_missing',
  'area_missing',
  'area_not_in_city',
  'area_archived',
  'featured_until_past',
  'featured_until_too_far',
  'featured_rank',
  'featured_not_on_market',
  'photographer_unavailable',
] as const;
export type ListingRule = (typeof LISTING_RULES)[number];

export class ListingRuleError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';
  readonly rule: ListingRule;

  constructor(rule: ListingRule) {
    super(`Listing rule broken: ${rule}`, { rule });
    this.rule = rule;
  }
}

/** Price rule codes; the first three are the ones the dashboard form checks too. */
export const PRICE_PROBLEMS = [
  'ours_above_official',
  'down_payment_not_below_ours',
  'installments_below_ours',
  'amount_invalid',
  'months_invalid',
  'deal_locked',
  'listing_archived',
] as const;
export type PriceProblem = (typeof PRICE_PROBLEMS)[number];

export class ListingPriceError extends DomainError {
  readonly code = 'LISTING_PRICE_INVALID';
  readonly kind = 'invalid';
  readonly problems: readonly PriceProblem[];

  constructor(problems: readonly PriceProblem[]) {
    super(`Listing price is not valid: ${problems.join(', ')}`, { problems: [...problems] });
    this.problems = problems;
  }
}

/** What is still missing before a house may be published. */
export const PUBLISH_PROBLEMS = [
  'title',
  'price',
  'photos',
  'owner_agreement',
  'area_archived',
] as const;
export type PublishProblem = (typeof PUBLISH_PROBLEMS)[number];

export class ListingStatusError extends DomainError {
  readonly code = 'LISTING_STATUS_INVALID';
  readonly kind = 'invalid';
  readonly missing: readonly PublishProblem[];

  constructor(from: ListingStatus, to: ListingStatus, missing: readonly PublishProblem[] = []) {
    const message =
      missing.length > 0
        ? `Listing is not ready to publish: ${missing.join(', ')}`
        : `A ${from} listing cannot become ${to}`;
    super(message, { from, to, ...(missing.length > 0 && { missing: [...missing] }) });
    this.missing = missing;
  }
}

/**
 * The exchange rate cannot be read because the settings were never written (#76). A state that
 * lasts until someone sets them up, so it answers 503 and is logged once. It answers as the
 * settings module's `SettingsMissingError` does, but stays its own class: one module's domain
 * cannot import another's, and the kernel holds no settings words.
 */
export class ExchangeRateUnavailableError extends DomainError {
  readonly code = 'INTERNAL';
  readonly kind = 'unavailable';
  override readonly logOnce = true;

  constructor() {
    super('The exchange rate is not set up yet');
  }
}
