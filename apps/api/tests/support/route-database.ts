import { areas, type Database, settings, staff } from '@uplink/db';
import { createScratchDatabase } from '@uplink/db/testing';
import { inject } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import type { Area } from '../../src/modules/areas/domain/area.ts';
import type { MediaUseCases } from '../../src/modules/media/application/media-use-cases.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import type { Actor } from '../../src/shared/kernel/permissions/index.ts';
import { AT, city, governorate, neighbourhood, settingsValues } from './area-fixtures.ts';
import { TEST_ADDRESSES, TEST_LIMITS } from './in-memory-app.ts';
import { memoryLogger } from './logger.ts';
import { inMemoryAuth } from './in-memory-auth-app.ts';
import { inMemoryMedia } from './media-use-cases.ts';

export const OWNER: Actor = { id: '00000000-0000-7000-8000-0000000001f1', role: 'owner' };
export const VIEWER: Actor = { id: '00000000-0000-7000-8000-0000000001f2', role: 'viewer' };
export const ADMIN: Actor = { id: '00000000-0000-7000-8000-0000000001f3', role: 'admin' };
export const AGENT: Actor = { id: '00000000-0000-7000-8000-0000000001f4', role: 'agent' };
export const PHOTOGRAPHER: Actor = {
  id: '00000000-0000-7000-8000-0000000001f5',
  role: 'photographer',
};
const ACTORS = new Map<string, Actor>(
  [OWNER, VIEWER, ADMIN, AGENT, PHOTOGRAPHER].map((actor) => [actor.role, actor]),
);

/** The role's member, or with `id`, another member in that role (a role changed since). */
const actorOf = (role: string | undefined, id: string | undefined): Actor | null => {
  const actor = ACTORS.get(role ?? '');
  if (actor === undefined) return null;
  return id === undefined ? actor : { ...actor, id };
};

const areaRow = (area: Area) => ({
  id: area.id,
  parentId: area.parentId,
  kind: area.kind,
  nameI18n: area.name,
  aliases: [...area.aliases],
  centroid: area.centroid,
  mapView: area.mapView,
});

/** A member of each role, a governorate, a city on offer, a neighbourhood and every setting. */
export const addFixtures = async (db: Database) => {
  await db.insert(staff).values(
    [...ACTORS.values()].map(({ id, role }) => ({
      id,
      role,
      name: `Sample ${role}`,
      email: `${role}.sample@example.com`,
      isSample: true,
    })),
  );
  await db.insert(areas).values([governorate(), city(), neighbourhood()].map(areaRow));
  const values = settingsValues();
  const stamp = { version: 1, updatedAt: AT, updatedBy: OWNER.id };
  await db.insert(settings).values([
    { key: 'contact', value: values.contact, ...stamp },
    { key: 'minSupportedVersion', value: values.minSupportedVersion, ...stamp },
    { key: 'exchangeRate', value: { usdToIqd: values.usdToIqd }, ...stamp },
    { key: 'featureFlags', value: values.featureFlags, ...stamp },
    { key: 'cities', value: values.cityIds, ...stamp },
  ]);
};

/**
 * A database of the file's own, with the fixtures, and the app on it as the API runs it. The
 * header `X-Test-Staff: <role>` signs in as that role's member; `X-Test-Staff-Id` gives the
 * member another id, as when someone's role changed.
 */
export type RouteDatabaseOptions = {
  /** Builds the media use cases on the database; in memory when left out. */
  readonly mediaOf?: (db: Database, appUrl: string) => Promise<MediaUseCases>;
  readonly mediaOrigin?: string;
};

export const routeDatabase = async (name: string, options: RouteDatabaseOptions = {}) => {
  const mediaOf = options.mediaOf ?? (() => Promise.resolve(inMemoryMedia().useCases));
  const urls = await createScratchDatabase(inject('ownerUrl'), name);
  const { db, close } = connectDatabase(
    { DATABASE_URL: urls.appUrl, DATABASE_POOL_MAX: 6 },
    'api',
    memoryLogger().logger,
  );
  await addFixtures(db);
  const app = createApp({
    env: {
      NODE_ENV: 'test',
      ...TEST_LIMITS,
      CORS_ORIGINS: [],
      ...TEST_ADDRESSES,
      MEDIA_PUBLIC_ORIGIN: options.mediaOrigin ?? TEST_ADDRESSES.MEDIA_PUBLIC_ORIGIN,
    },
    logger: memoryLogger().logger,
    socketAddress: () => '203.0.113.7',
    checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
    useCases: createUseCases(db, { now: () => new Date() }, await mediaOf(db, urls.appUrl)),
    auth: inMemoryAuth().useCases,
    rateLimiter: () => Promise.resolve(),
    resolveActor: (c) =>
      Promise.resolve(actorOf(c.req.header('X-Test-Staff'), c.req.header('X-Test-Staff-Id'))),
  });
  const send = async (
    method: string,
    path: string,
    as?: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    app.request(path, {
      method,
      headers: {
        ...(as === undefined ? {} : { 'X-Test-Staff': as }),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { db, close, app, send };
};

export const errorOf = async (res: Response) =>
  ((await res.json()) as { error: { code: string; details?: Record<string, unknown> } }).error;
