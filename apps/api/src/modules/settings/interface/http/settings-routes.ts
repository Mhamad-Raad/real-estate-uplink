import { createRoute } from '@hono/zod-openapi';
import {
  appConfigSchema,
  staffSettingsSchema,
  updateSettingsRequestSchema,
} from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import {
  createRouter,
  errorContent,
  jsonBody,
  jsonContent,
} from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import type { createGetAppConfig } from '../../application/get-app-config.ts';
import type {
  createGetStaffSettings,
  createUpdateSettings,
} from '../../application/staff-settings.ts';
import { presentAppConfig, presentStaffSettings } from './settings-presenters.ts';

export type SettingsUseCases = {
  readonly getStaffSettings: ReturnType<typeof createGetStaffSettings>;
  readonly updateSettings: ReturnType<typeof createUpdateSettings>;
  readonly getAppConfig: ReturnType<typeof createGetAppConfig>;
};

const getStaff = createRoute({
  method: 'get',
  path: '/v1/staff/settings',
  tags: ['settings'],
  summary: 'The Settings screen',
  responses: {
    200: jsonContent(staffSettingsSchema, 'The settings'),
    401: errorContent('Not signed in'),
    403: errorContent('Not allowed'),
    404: errorContent('Not set up yet'),
  },
});

const update = createRoute({
  method: 'put',
  path: '/v1/staff/settings',
  tags: ['settings'],
  summary: 'Save the Settings screen',
  request: { body: jsonBody(updateSettingsRequestSchema) },
  responses: {
    200: jsonContent(staffSettingsSchema, 'The settings as saved'),
    400: errorContent('The request does not match its schema'),
    401: errorContent('Not signed in'),
    403: errorContent('Not allowed'),
    404: errorContent('Not set up yet'),
    409: errorContent('Changed by someone else'),
    422: errorContent('A city on offer is not ready'),
  },
});

const appConfig = createRoute({
  method: 'get',
  path: '/v1/public/app-config',
  tags: ['settings'],
  summary: 'What the app needs before its first screen',
  responses: {
    200: jsonContent(appConfigSchema, 'The app config'),
    429: errorContent('Too many requests'),
    503: errorContent('Not set up yet'),
  },
});

export const createStaffSettingsRoutes = (useCases: SettingsUseCases) =>
  createRouter()
    .openapi(getStaff, async (c) => {
      const settings = await useCases.getStaffSettings(staffContextOf(c));
      return c.json(presentStaffSettings(settings), 200);
    })
    .openapi(update, async (c) => {
      const { version, ...values } = c.req.valid('json');
      const saved = await useCases.updateSettings(staffContextOf(c), values, version);
      return c.json(presentStaffSettings(saved), 200);
    });

/** `guard` runs first: the rate limit and the cache headers. */
export const createPublicSettingsRoutes = (
  useCases: SettingsUseCases,
  guard: readonly MiddlewareHandler<AppEnv>[],
) => {
  const router = createRouter();
  router.use(appConfig.path, ...guard);
  return router.openapi(appConfig, async (c) =>
    c.json(presentAppConfig(await useCases.getAppConfig()), 200),
  );
};
