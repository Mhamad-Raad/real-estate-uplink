import { DomainError } from '../../../shared/kernel/errors.ts';

/** A wrong email and a wrong password get this same error, so neither is given away. */
export class InvalidCredentialsError extends DomainError {
  readonly code = 'INVALID_CREDENTIALS';
  readonly kind = 'unauthenticated';

  /** Tries left before sign-in for this email stops for a while. */
  constructor(triesLeft: number) {
    super('Email or password is wrong', { triesLeft });
  }
}

/** A signed-in member typed their current password wrong (to change it, or two-factor). */
export class WrongPasswordError extends DomainError {
  readonly code = 'INVALID_CREDENTIALS';
  readonly kind = 'invalid';

  constructor() {
    super('The password is wrong');
  }
}

/** Only said after the right password, so it tells nothing to someone guessing. */
export class StaffDisabledError extends DomainError {
  readonly code = 'STAFF_DISABLED';
  readonly kind = 'forbidden';

  constructor() {
    super('This staff account is turned off');
  }
}

/** Sign-in for this account paused too often in a day; a password reset opens it again. */
export class SignInLockedError extends DomainError {
  readonly code = 'SIGN_IN_LOCKED';
  readonly kind = 'forbidden';

  constructor() {
    super('Sign-in is locked until the password is reset');
  }
}

export class TwoFactorInvalidError extends DomainError {
  readonly code = 'TWO_FACTOR_INVALID';
  readonly kind = 'unauthenticated';

  /** Tries left for this sign-in's code, when it is waiting for one. */
  constructor(triesLeft?: number) {
    super('The code is wrong', triesLeft === undefined ? undefined : { triesLeft });
  }
}

export type ChallengeEnd = 'expired' | 'tooManyTries';

/** The sign-in that asked for a code is gone (expired, used, or too many wrong codes). */
export class TwoFactorChallengeExpiredError extends DomainError {
  readonly code = 'TWO_FACTOR_CHALLENGE_EXPIRED';
  readonly kind = 'unauthenticated';

  readonly reason: ChallengeEnd;

  constructor(reason: ChallengeEnd) {
    super('Sign in again', { reason });
    this.reason = reason;
  }
}

export class TwoFactorSetupRequiredError extends DomainError {
  readonly code = 'TWO_FACTOR_SETUP_REQUIRED';
  readonly kind = 'forbidden';

  constructor() {
    super('Turn on two-factor sign-in first');
  }
}

export class TwoFactorAlreadyEnabledError extends DomainError {
  readonly code = 'TWO_FACTOR_ALREADY_ENABLED';
  readonly kind = 'conflict';

  constructor() {
    super('Two-factor sign-in is already on');
  }
}

export class TwoFactorNotEnabledError extends DomainError {
  readonly code = 'TWO_FACTOR_NOT_ENABLED';
  readonly kind = 'conflict';

  constructor() {
    super('Two-factor sign-in is not on');
  }
}

export class ResetTokenInvalidError extends DomainError {
  readonly code = 'RESET_TOKEN_INVALID';
  readonly kind = 'invalid';

  constructor() {
    super('The link is wrong, used or expired');
  }
}

export class StaffEmailTakenError extends DomainError {
  readonly code = 'STAFF_EMAIL_TAKEN';
  readonly kind = 'conflict';

  constructor() {
    super('A staff member with this email exists');
  }
}

/**
 * A change that would lock the team out (changing yourself, leaving no active owner), or a
 * set-password link for someone who gets none (turned off, or a sample row).
 */
export class StaffChangeNotAllowedError extends DomainError {
  readonly code = 'STAFF_CHANGE_NOT_ALLOWED';
  readonly kind = 'conflict';

  constructor(reason: 'self' | 'lastOwner' | 'ownerExists' | 'noPasswordLink') {
    super(`This staff change is not allowed: ${reason}`, { reason });
  }
}
