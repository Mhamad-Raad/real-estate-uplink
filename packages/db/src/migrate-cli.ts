import { requireMigrationUrl } from './cli-env.ts';
import { migrateDatabase } from './migrate.ts';

await migrateDatabase(requireMigrationUrl());
console.info('Migrations applied.');
