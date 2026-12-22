import type {
  IdempotencyClaim,
  IdempotencyStore,
  SavedResponse,
} from '../../src/shared/kernel/idempotency.ts';

type Row = {
  requestHash: string;
  response: SavedResponse | null;
  createdAt: Date;
  expiresAt: Date;
};

/** Same rules as the Postgres store, kept in a map. */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  readonly rows = new Map<string, Row>();

  readonly claim: IdempotencyStore['claim'] = ({ scope, key, requestHash }, times) => {
    const id = `${scope}\n${key}`;
    const row = this.rows.get(id);
    const free =
      row === undefined ||
      row.expiresAt <= times.now ||
      (row.response === null && row.createdAt <= times.staleBefore);
    if (free) {
      this.rows.set(id, {
        requestHash,
        response: null,
        createdAt: times.now,
        expiresAt: times.expiresAt,
      });
      return Promise.resolve<IdempotencyClaim>({ kind: 'new' });
    }
    if (row.requestHash !== requestHash) return Promise.resolve({ kind: 'mismatch' });
    if (row.response === null) return Promise.resolve({ kind: 'in_progress' });
    return Promise.resolve({ kind: 'replay', response: row.response });
  };

  readonly save: IdempotencyStore['save'] = (scope, key, response) => {
    const row = this.rows.get(`${scope}\n${key}`);
    if (row !== undefined) row.response = response;
    return Promise.resolve();
  };

  readonly release: IdempotencyStore['release'] = (scope, key) => {
    this.rows.delete(`${scope}\n${key}`);
    return Promise.resolve();
  };
}
