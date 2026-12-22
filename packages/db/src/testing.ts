import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { migrateDatabase } from './migrate.ts';

/** Same image as `infra/docker/compose.local.yml`; a test keeps the two in step. */
export const POSTGIS_IMAGE =
  'postgis/postgis:18-3.7@sha256:5444531ee802df86c55f9c9b36f95b1c56b99768278c48105e9e927fe8359a7a';

export type TestDatabase = { readonly url: string; readonly stop: () => Promise<void> };

/** Starts a throwaway PostGIS server in Docker and applies every migration to it. */
export const startTestDatabase = async (): Promise<TestDatabase> => {
  const container = await new PostgreSqlContainer(POSTGIS_IMAGE)
    // The official PostGIS images are built for amd64 only; arm64 machines run them emulated.
    .withPlatform('linux/amd64')
    .withDatabase('uplink_test')
    .start();
  const url = container.getConnectionUri();
  await migrateDatabase(url);
  return {
    url,
    stop: async () => {
      await container.stop();
    },
  };
};
