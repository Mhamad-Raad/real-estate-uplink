import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { migrateDatabase } from './migrate.ts';

/** Same image as `infra/docker/compose.local.yml`; a test keeps the two in step. */
export const POSTGIS_IMAGE =
  'postgis/postgis:18-3.7@sha256:5444531ee802df86c55f9c9b36f95b1c56b99768278c48105e9e927fe8359a7a';

export type TestDatabase = {
  /** The owner, who migrates: for tests of the schema itself. */
  readonly ownerUrl: string;
  /** A member of the app role (`uplink_test_app`), as the API logs in. API tests use this one. */
  readonly appUrl: string;
  readonly stop: () => Promise<void>;
};

const APP_LOGIN = { user: 'uplink_api_test', password: 'uplink-api-test' } as const;

const TEST_DATABASE = 'uplink_test';

/** Adds the API's kind of login: a member of the database's app role, which owns nothing. */
const createAppLogin = async (ownerUrl: string) => {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(
      `create role ${APP_LOGIN.user} login password '${APP_LOGIN.password}' in role ${TEST_DATABASE}_app`,
    );
  } finally {
    await client.end();
  }
  const url = new URL(ownerUrl);
  url.username = APP_LOGIN.user;
  url.password = APP_LOGIN.password;
  return url.toString();
};

/**
 * Testcontainers looks for Docker at the default socket only. When `DOCKER_HOST` is not set, use
 * the Docker CLI's current context, so Colima and similar setups work without extra setup.
 */
const useCurrentDockerContext = () => {
  if (process.env.DOCKER_HOST !== undefined) return;
  const host = execFileSync(
    'docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    { encoding: 'utf8' },
  ).trim();
  if (host === '' || host === 'unix:///var/run/docker.sock') return;
  process.env.DOCKER_HOST = host;
  // Inside the Docker VM the socket is at the usual place; the cleanup container mounts it.
  process.env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE ??= '/var/run/docker.sock';
};

/** Starts a throwaway PostGIS server in Docker and applies every migration to it. */
export const startTestDatabase = async (): Promise<TestDatabase> => {
  useCurrentDockerContext();
  const container = await new PostgreSqlContainer(POSTGIS_IMAGE)
    // The official PostGIS images are built for amd64 only; arm64 machines run them emulated.
    .withPlatform('linux/amd64')
    .withDatabase(TEST_DATABASE)
    .start();
  const ownerUrl = container.getConnectionUri();
  await migrateDatabase(ownerUrl);
  return {
    ownerUrl,
    appUrl: await createAppLogin(ownerUrl),
    stop: async () => {
      await container.stop();
    },
  };
};
