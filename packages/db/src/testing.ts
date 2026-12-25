import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { migrateDatabase } from './migrate.ts';

/** The base of `infra/docker/postgres/Dockerfile` (which adds pgBackRest); a test keeps them in step. */
export const POSTGIS_IMAGE =
  'postgis/postgis:18-3.7@sha256:5444531ee802df86c55f9c9b36f95b1c56b99768278c48105e9e927fe8359a7a';

export type TestDatabase = {
  /** The owner, who migrates: for tests of the schema itself. */
  readonly ownerUrl: string;
  /** A member of the app role (`uplink_test_app`), as the API logs in. API tests use this one. */
  readonly appUrl: string;
  readonly stop: () => Promise<void>;
};

const TEST_DATABASE = 'uplink_test';

/** Adds the API's kind of login: a member of the database's app role, which owns nothing. */
const createAppLogin = async (ownerUrl: string, database: string) => {
  const login = { user: `${database}_api`, password: `${database}-api-password` };
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(
      `create role ${login.user} login password '${login.password}' in role ${database}_app`,
    );
  } finally {
    await client.end();
  }
  const url = new URL(ownerUrl);
  url.username = login.user;
  url.password = login.password;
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
    appUrl: await createAppLogin(ownerUrl, TEST_DATABASE),
    stop: async () => {
      await container.stop();
    },
  };
};

const DATABASE_NAME = /^[a-z][a-z0-9_]{0,40}$/;

/**
 * Another empty, migrated database on the same test server, with its own app login, for a test
 * file that needs data no other file may touch (settings are one set per database).
 */
export const createScratchDatabase = async (ownerUrl: string, name: string) => {
  if (!DATABASE_NAME.test(name)) throw new Error(`Not a database name: ${name}`);
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(`create database ${name}`);
  } finally {
    await client.end();
  }
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  await migrateDatabase(url.toString());
  return { ownerUrl: url.toString(), appUrl: await createAppLogin(url.toString(), name) };
};

export { seedSamples } from './seed/seed.ts';
