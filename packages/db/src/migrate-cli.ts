import { requireDatabaseUrl } from './cli-env.ts';
import { migrateDatabase } from './migrate.ts';

await migrateDatabase(requireDatabaseUrl());
console.info('Migrations applied.');
