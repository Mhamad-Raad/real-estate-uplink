import type { Database } from '@uplink/db';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Transactions } from '../kernel/transactions.ts';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
/** The database, or the transaction open for this piece of work. Both read and write the same way. */
export type Executor = Database | Transaction;

export type Snapshot = <T>(read: (executor: Executor) => Promise<T>) => Promise<T>;

/**
 * Keeps the open transaction with the work that opened it, so adapters write on it without being
 * handed it. Work run inside other work becomes a savepoint of the outer transaction.
 */
export const createDrizzleTransactions = (db: Database) => {
  const open = new AsyncLocalStorage<Transaction>();
  const transactions: Transactions = {
    run: async (work) => {
      const outer = open.getStore();
      const runner = outer ?? db;
      return runner.transaction(async (tx) => open.run(tx, work));
    },
  };
  /** What adapters write with: the open transaction, else the database. */
  const executor = (): Executor => open.getStore() ?? db;
  /**
   * For a read of several queries that must agree: all see the database as it was at the first.
   * Inside open work they run on that, which holds the lock that keeps others from writing.
   */
  const snapshot: Snapshot = async (read) => {
    const outer = open.getStore();
    if (outer !== undefined) return read(outer);
    return db.transaction(read, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  };
  return { transactions, executor, snapshot };
};
