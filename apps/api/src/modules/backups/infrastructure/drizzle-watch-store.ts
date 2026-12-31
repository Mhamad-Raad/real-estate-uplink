import { backupWatch, type Database } from '@uplink/db';
import { z } from 'zod';
import type { WatchStore } from '../application/ports.ts';
import { BACKUP_PROBLEMS, NOTHING_SEEN, type WatchState } from '../domain/backup-watch.ts';

const date = z.iso.datetime().transform((value) => new Date(value));
const problems = z
  .array(z.tuple([z.enum(BACKUP_PROBLEMS), date]))
  .transform((entries) => new Map(entries));

/** How the state is written: dates as text, maps as lists of pairs. */
const stateSchema = z.object({
  checkedAt: date.nullable(),
  wal: z.object({ failingSince: date.nullable(), lastFailedAt: date.nullable() }),
  open: problems,
  told: z
    .array(
      z.tuple([
        z.uuid(),
        z.object({
          problems,
          at: date.nullable(),
          attempts: z.int().min(0),
          retryAt: date.nullable(),
        }),
      ]),
    )
    .transform((entries) => new Map(entries)),
});

const write = (state: WatchState) => ({
  ...state,
  open: [...state.open],
  told: [...state.told].map(([id, told]) => [id, { ...told, problems: [...told.problems] }]),
});

export const createDrizzleWatchStore = (db: Database): WatchStore => ({
  read: async () => {
    const [row] = await db.select({ state: backupWatch.state }).from(backupWatch);
    return row === undefined ? null : stateSchema.parse(row.state);
  },
  update: (change) =>
    db.transaction(async (tx) => {
      // Makes the row if it is the first time, so there is always one to lock.
      await tx
        .insert(backupWatch)
        .values({ state: write(NOTHING_SEEN) })
        .onConflictDoNothing();
      const [row] = await tx.select({ state: backupWatch.state }).from(backupWatch).for('update');
      const { state, result } = change(stateSchema.parse(row?.state));
      await tx.update(backupWatch).set({ state: write(state) });
      return result;
    }),
});
