import { DomainError } from '../../../shared/kernel/errors.ts';

/** Which rule an area write broke; the dashboard picks its words by it. */
export type AreaRule =
  | 'parent_missing'
  | 'parent_kind'
  | 'parent_archived'
  | 'map_view_city_only'
  | 'center_outside_map'
  | 'kind_locked'
  | 'parent_locked'
  | 'has_active_children'
  | 'offered_city';

export class AreaRuleError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';
  readonly rule: AreaRule;
  constructor(rule: AreaRule) {
    super(`Area rule broken: ${rule}`, { rule });
    this.rule = rule;
  }
}
