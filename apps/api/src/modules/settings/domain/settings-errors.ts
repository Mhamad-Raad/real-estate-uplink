import { DomainError } from '../../../shared/kernel/errors.ts';

export type SettingsRule = 'city_not_ready';

export class SettingsRuleError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly kind = 'invalid';
  readonly rule: SettingsRule;
  constructor(rule: SettingsRule) {
    super(`Settings rule broken: ${rule}`, { rule });
    this.rule = rule;
  }
}

/** The first settings are written once; after that only the Settings screen changes them. */
export class SettingsExistError extends DomainError {
  readonly code = 'VERSION_CONFLICT';
  readonly kind = 'conflict';
  constructor() {
    super('This database already has settings; change them on the Settings screen');
  }
}

/** Some settings rows are there and some are not, which neither the app nor the API ever leaves. */
export class SettingsIncompleteError extends DomainError {
  readonly code = 'INTERNAL';
  readonly kind = 'conflict';
  constructor() {
    super(
      'The settings are incomplete: some rows exist and some are missing. Nothing was written, ' +
        'and the Settings screen cannot open until the rows are repaired in the database',
    );
  }
}

/** The settings rows were never written, so the app cannot be told how to start. */
export class SettingsMissingError extends DomainError {
  readonly code = 'INTERNAL';
  readonly kind = 'unavailable';
  override readonly logOnce = true;
  constructor() {
    super('The settings are not set up yet');
  }
}
