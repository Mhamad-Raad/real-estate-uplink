import { readMigrationFiles } from 'drizzle-orm/migrator';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_FOLDER } from '../src/migrate.ts';

describe('the migration journal', () => {
  it('lists migrations oldest first: one older than the last applied is skipped in silence', () => {
    const times = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER }).map(
      ({ folderMillis }) => folderMillis,
    );
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
  });
});
