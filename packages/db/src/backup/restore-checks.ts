/** Thrown when the restore test cannot go on, or a check on the restored database fails. */
export class RestoreTestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RestoreTestError';
  }
}

/** Rows per table, keyed `schema.table`. */
export type RowCounts = Readonly<Record<string, number>>;

export type AppliedMigration = { readonly hash: string; readonly createdAt: number };

export type ExpectedMigration = { readonly hash: string; readonly folderMillis: number };

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asArray = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** Reads the JSON object of row counts that the count query prints. */
export const parseRowCounts = (json: string): RowCounts => {
  const value: unknown = JSON.parse(json);
  if (!isRecord(value)) throw new RestoreTestError('The row counts are not an object.');
  const counts: Record<string, number> = {};
  for (const [table, count] of Object.entries(value)) {
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
      throw new RestoreTestError(`The row count of ${table} is not a whole number.`);
    }
    counts[table] = count;
  }
  return counts;
};

/** Every table whose count differs, or that one side lacks. Empty when both match. */
export const compareRowCounts = (expected: RowCounts, actual: RowCounts): readonly string[] => {
  const tables = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
  return tables.flatMap((table) => {
    const want = expected[table];
    const got = actual[table];
    if (want === undefined) return [`${table}: only in the restored database`];
    if (got === undefined) return [`${table}: missing from the restored database`];
    return want === got ? [] : [`${table}: ${String(want)} rows expected, ${String(got)} restored`];
  });
};

/** Reads `hash|created_at` lines, as psql prints the migrations table. */
export const parseAppliedMigrations = (text: string): readonly AppliedMigration[] =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [hash, createdAt, ...rest] = line.split('|');
      const millis = Number(createdAt);
      if (hash === undefined || hash === '' || rest.length > 0 || !Number.isSafeInteger(millis)) {
        throw new RestoreTestError(`Unexpected line in the migrations table: ${line}`);
      }
      return { hash, createdAt: millis };
    });

/**
 * Compares the migrations the restored database has applied with the ones in the code. Empty when
 * every migration is applied with the same content and nothing else is.
 */
export const compareMigrations = (
  expected: readonly ExpectedMigration[],
  applied: readonly AppliedMigration[],
): readonly string[] => {
  const appliedAt = new Map(applied.map((migration) => [migration.createdAt, migration.hash]));
  const known = new Set(expected.map((migration) => migration.folderMillis));
  const problems = expected.flatMap(({ hash, folderMillis }) => {
    const found = appliedAt.get(folderMillis);
    if (found === undefined) return [`migration from ${String(folderMillis)} is not applied`];
    return found === hash ? [] : [`migration from ${String(folderMillis)} differs from the code`];
  });
  const unknown = applied
    .filter((migration) => !known.has(migration.createdAt))
    .map((migration) => `migration from ${String(migration.createdAt)} is not in the code`);
  return [...problems, ...unknown];
};

export type BackupInfo = {
  readonly label: string;
  /** When the backup finished. */
  readonly stoppedAt: Date;
};

/** The newest backup in `pgbackrest info --output=json`. */
export const latestBackup = (infoJson: string, stanza: string): BackupInfo => {
  const info: unknown = JSON.parse(infoJson);
  const entry = asArray(info).find((item) => isRecord(item) && item.name === stanza);
  const latest = asArray(isRecord(entry) ? entry.backup : undefined).at(-1);
  const label = isRecord(latest) ? latest.label : undefined;
  const timestamp = isRecord(latest) ? latest.timestamp : undefined;
  const stop = isRecord(timestamp) ? timestamp.stop : undefined;
  if (typeof label !== 'string' || label === '') {
    throw new RestoreTestError(`No backup of stanza ${stanza} yet. Run \`pnpm db:backup\` first.`);
  }
  if (typeof stop !== 'number' || !Number.isSafeInteger(stop)) {
    throw new RestoreTestError(`Backup ${label} has no finish time.`);
  }
  return { label, stoppedAt: new Date(stop * 1000) };
};

/** Reads RESTORE_TEST_MAX_AGE_HOURS: unset means no limit. */
export const parseMaxAgeHours = (value: string | undefined): number | null => {
  if (value === undefined || value === '') return null;
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new RestoreTestError('RESTORE_TEST_MAX_AGE_HOURS must be a number of hours above 0.');
  }
  return hours;
};

/** The backup's age in hours; throws when it is older than the limit, if there is one. */
export const checkBackupAge = (
  { label, stoppedAt }: BackupInfo,
  now: Date,
  maxHours: number | null,
): number => {
  const hours = (now.getTime() - stoppedAt.getTime()) / 3_600_000;
  if (maxHours !== null && hours > maxHours) {
    throw new RestoreTestError(
      `The latest backup ${label} is ${hours.toFixed(1)} hours old, over the ${String(maxHours)} allowed: the nightly backup did not run.`,
    );
  }
  return hours;
};
