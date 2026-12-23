import type {
  IdempotencyClaim,
  IdempotencyStore,
  SavedResponse,
} from '../../src/shared/kernel/idempotency.ts';

type Row = {
  requestHash: string;
  claimId: string;
  response: SavedResponse | null;
  createdAt: Date;
  expiresAt: Date;
};

/** Same rules as the Postgres store, kept in a map. */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  readonly rows = new Map<string, Row>();
  #claims = 0;

  readonly claim: IdempotencyStore['claim'] = ({ scope, key, requestHash }, times) => {
    const id = `${scope}\n${key}`;
    const row = this.rows.get(id);
    const free =
      row === undefined ||
      row.expiresAt <= times.now ||
      (row.response === null && row.createdAt <= times.staleBefore);
    if (free) {
      this.#claims += 1;
      const claimId = `claim-${String(this.#claims)}`;
      this.rows.set(id, {
        requestHash,
        claimId,
        response: null,
        createdAt: times.now,
        expiresAt: times.expiresAt,
      });
      return Promise.resolve<IdempotencyClaim>({ kind: 'new', claimId });
    }
    if (row.requestHash !== requestHash) return Promise.resolve({ kind: 'mismatch' });
    if (row.response === null) return Promise.resolve({ kind: 'in_progress' });
    return Promise.resolve({ kind: 'replay', response: row.response });
  };

  readonly save: IdempotencyStore['save'] = (claimId, response) => {
    const row = [...this.rows.values()].find((candidate) => candidate.claimId === claimId);
    if (row !== undefined) row.response = response;
    return Promise.resolve(row !== undefined);
  };

  readonly release: IdempotencyStore['release'] = (claimId) => {
    for (const [id, row] of this.rows) if (row.claimId === claimId) this.rows.delete(id);
    return Promise.resolve();
  };
}
