import type { Database } from '@uplink/db';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Transactions } from '../kernel/transactions.ts';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
/** The database, or the transaction open for this piece of work. Both read and write the same way. */
export type Executor = Database | Transaction;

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
  return { transactions, executor };
};
