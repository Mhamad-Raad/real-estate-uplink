import { DomainError } from '../../../shared/kernel/errors.ts';

/** Which tour rule a staff write broke; screens pick words by it (`details.rule`). */
export const TOUR_RULES = [
  'pano_xml_invalid',
  'too_many_rooms',
  'too_many_doors',
  'too_many_files',
  'listing_archived',
  'import_running',
  'import_ended',
  'room_already_sent',
  'room_unknown',
  'tour_not_walkable',
] as const;
export type TourRule = (typeof TOUR_RULES)[number];

export class TourRuleError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';
  readonly rule: TourRule;

  constructor(rule: TourRule) {
    super(`Tour rule broken: ${rule}`, { rule });
    this.rule = rule;
  }
}
