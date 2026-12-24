import { DomainError } from '../../../shared/kernel/errors.ts';
import type { ListingStatus } from './vocabulary.ts';

/** Which rule a house write broke, beside the price and status rules; screens pick words by it. */
export type ListingRule =
  | 'floor_number_not_apartment'
  | 'land_on_apartment'
  | 'bedrooms_missing'
  | 'bathrooms_missing'
  | 'fact_out_of_range'
  | 'feature_twice'
  | 'title_missing'
  | 'area_not_in_city'
  | 'area_archived'
  | 'featured_until_past'
  | 'featured_rank'
  | 'featured_archived';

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
export type PriceProblem =
  | 'ours_above_official'
  | 'down_payment_not_below_ours'
  | 'installments_below_ours'
  | 'amount_invalid'
  | 'months_invalid'
  | 'deal_locked';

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
export type PublishProblem = 'photos' | 'owner_agreement' | 'title' | 'price';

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
