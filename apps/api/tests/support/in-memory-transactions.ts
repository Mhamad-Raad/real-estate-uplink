import type { Transactions } from '../../src/shared/kernel/transactions.ts';

/** Runs work straight away and counts how many units of work were started and undone. */
export const inMemoryTransactions = () => {
  const counts = { started: 0, undone: 0 };
  const transactions: Transactions = {
    run: async (work) => {
      counts.started += 1;
      try {
        return await work();
      } catch (error) {
        counts.undone += 1;
        throw error;
      }
    },
  };
  return { transactions, counts };
};
