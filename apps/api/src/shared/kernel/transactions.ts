/**
 * Runs work as one unit: every write the work makes through our adapters commits together, or none
 * does when it throws. Use cases and the idempotency guard take this port, never a database.
 */
export type Transactions = {
  readonly run: <T>(work: () => Promise<T>) => Promise<T>;
};
