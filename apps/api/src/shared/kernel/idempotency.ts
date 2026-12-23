import { DomainError } from './errors.ts';

export type SavedResponse = { readonly status: number; readonly body: unknown };

export type IdempotencyRequest = {
  readonly scope: string;
  readonly key: string;
  readonly requestHash: string;
};

export type IdempotencyClaim =
  /** The request may run; `claimId` proves it holds the key when it saves or releases it. */
  | { readonly kind: 'new'; readonly claimId: string }
  | { readonly kind: 'replay'; readonly response: SavedResponse }
  | { readonly kind: 'in_progress' }
  | { readonly kind: 'mismatch' };

export type ClaimTimes = {
  readonly now: Date;
  /** When the saved answer may be forgotten. */
  readonly expiresAt: Date;
  /** An unanswered claim older than this is taken to have crashed and may be claimed again. */
  readonly staleBefore: Date;
};

/** Remembers the answer to a request, by scope and key, so a retry is answered the same way. */
export type IdempotencyStore = {
  readonly claim: (request: IdempotencyRequest, times: ClaimTimes) => Promise<IdempotencyClaim>;
  /**
   * Saves the answer. Returns false when another claim took the key over in the meantime: then
   * nothing is saved, and the caller must undo its writes, or a retry would run them again.
   */
  readonly save: (claimId: string, response: SavedResponse) => Promise<boolean>;
  /** Frees the key for a retry, unless another claim took it over in the meantime. */
  readonly release: (claimId: string) => Promise<void>;
};

export class IdempotencyKeyReusedError extends DomainError {
  readonly code = 'IDEMPOTENCY_KEY_REUSED';
  readonly kind = 'invalid';

  constructor() {
    super('This idempotency key was used for a different request');
  }
}

export class IdempotencyInProgressError extends DomainError {
  readonly code = 'IDEMPOTENCY_IN_PROGRESS';
  readonly kind = 'conflict';

  constructor(message = 'A request with this idempotency key is still running') {
    super(message);
  }
}

/** This request ran so long that a retry took its key over; its writes are undone. */
export class IdempotencyClaimLostError extends IdempotencyInProgressError {
  constructor() {
    super('A newer request with this idempotency key took it over');
  }
}
