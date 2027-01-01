import boundaries from 'eslint-plugin-boundaries';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { NO_DATABASE_PACKAGE } from './base.js';
import { NO_DOUBLE_CAST, NO_DYNAMIC_IMPORT } from './restricted-syntax.js';

const SOURCE = ['**/*.{ts,tsx}'];
const TESTS = ['**/*.test.{ts,tsx}', '**/tests/**', '**/e2e/**'];

const CONFIG_FILES = ['*.config.ts', '*.setup.ts', '*.d.ts'];

const SAME_MODULE = { module: '{{ from.element.captured.module }}' };

const own = (/** @type {string[]} */ ...types) =>
  types.map((type) => ({ element: { type, captured: SAME_MODULE } }));
const any = (/** @type {string[]} */ ...types) => types.map((type) => ({ element: { type } }));

/**
 * @param {string} from
 * @param {object[]} to
 */
const allow = (from, to) => ({ from: { element: { type: from } }, allow: { to } });

/**
 * @param {object[]} elements
 * @param {object[]} policies
 * @returns {import('eslint').Linter.Config}
 */
const layers = (elements, policies) => ({
  files: SOURCE,
  ignores: [...TESTS, ...CONFIG_FILES],
  plugins: { boundaries },
  languageOptions: { parser: tseslint.parser },
  settings: {
    'boundaries/elements': elements,
    'boundaries/files': [
      {
        pattern:
          '**/src/{main,worker,app,wiring,media-wiring,backup-wiring,bootstrap-owner,bootstrap-settings}.ts',
        category: 'composition',
      },
      // Next.js runs it once when a server starts.
      { pattern: '**/instrumentation.ts', category: 'composition' },
      // Next.js runs it on the server before each request.
      { pattern: '**/proxy.ts', category: 'composition' },
      // Next.js runs it in the browser before the page is interactive.
      { pattern: '**/instrumentation-client.ts', category: 'composition' },
    ],
    'boundaries/dependency-nodes': ['import', 'export', 'dynamic-import', 'require'],
    'import/resolver': { typescript: { alwaysTryTypes: true } },
  },
  rules: {
    'boundaries/no-unknown-files': 'error',
    'boundaries/dependencies': ['error', { default: 'disallow', policies }],
  },
});

/**
 * @param {string} layer
 * @param {string} banned pattern of package names the layer may not import
 * @param {string} message
 * @returns {import('eslint').Linter.Config}
 */
const banPackages = (layer, banned, message) => ({
  files: [`**/src/modules/*/${layer}/**/*.ts`],
  ignores: TESTS,
  rules: {
    'no-restricted-imports': ['error', { patterns: [{ regex: banned, message }] }],
    'no-restricted-syntax': ['error', NO_DOUBLE_CAST, NO_DYNAMIC_IMPORT],
  },
});

/** API layers: domain <- application <- infrastructure and interface. */
export const apiBoundaries = defineConfig(
  // Only adapters and the composition roots talk to the database package, and never to its
  // test helpers; tests may use both.
  {
    files: [
      '**/src/modules/*/infrastructure/**/*.ts',
      '**/src/shared/infrastructure/**/*.ts',
      '**/src/{main,worker,wiring,media-wiring,backup-wiring,bootstrap-owner,bootstrap-settings}.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^@uplink/db/testing$', message: 'Test helpers stay in tests.' }] },
      ],
    },
  },
  { files: TESTS, rules: { 'no-restricted-imports': 'off' } },
  // The kernel is shared by every domain, so it takes no library but Zod and the shared contracts.
  {
    files: ['**/src/shared/kernel/**/*.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\.|zod$|@uplink/contracts$)',
              message: 'The kernel imports only itself, zod and @uplink/contracts.',
            },
          ],
        },
      ],
    },
  },
  layers(
    [
      { type: 'config', pattern: 'src/config' },
      { type: 'kernel', pattern: 'src/shared/kernel' },
      { type: 'shared-http', pattern: 'src/shared/http' },
      { type: 'shared-infrastructure', pattern: 'src/shared/infrastructure' },
      ...['domain', 'application', 'infrastructure', 'interface'].map((type) => ({
        type,
        pattern: `src/modules/*/${type}`,
        capture: ['module'],
      })),
    ],
    [
      {
        from: { file: { categories: 'composition' } },
        allow: { to: [...any('*'), { file: { categories: 'composition' } }] },
      },
      allow('config', any('config', 'kernel')),
      allow('kernel', any('kernel')),
      allow('shared-http', any('shared-http', 'kernel')),
      allow('shared-infrastructure', any('shared-infrastructure', 'kernel', 'config')),
      allow('domain', [...own('domain'), ...any('kernel')]),
      allow('application', [...own('domain'), ...any('application', 'kernel')]),
      allow('infrastructure', [
        ...own('domain', 'application', 'infrastructure'),
        ...any('shared-infrastructure', 'kernel'),
      ]),
      allow('interface', [
        ...own('domain', 'application', 'interface'),
        ...any('shared-http', 'kernel'),
      ]),
    ],
  ),
  banPackages('domain', '^[^.]', 'The domain imports nothing outside itself and shared/kernel.'),
  banPackages(
    'application',
    '^(?!\\.|@uplink/(contracts|i18n)(/|$)|@uplink/pano2vr$)',
    'Use cases depend on ports. Put the library behind one in infrastructure.',
  ),
);

/**
 * Sample data reaches the app only through `src/mocks`, so it can be removed in one place.
 * @type {import('eslint').Linter.Config}
 */
const SAMPLES_ONLY_IN_MOCKS = {
  files: SOURCE,
  ignores: [...TESTS, '**/src/mocks/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['@uplink/api-client/sample', '@uplink/contracts/samples'],
            message: 'Sample data comes in through src/mocks only.',
          },
          // Setting this rule replaces the shared list, so the database ban is repeated here.
          NO_DATABASE_PACKAGE,
        ],
      },
    ],
  },
};

/**
 * App layers: routes -> features -> ui and lib. Features use each other only through index.ts.
 * Sample data only in mocks.
 * @param {{ routes: string, mocksInLib?: boolean }} options folder that holds the route files, and
 *   whether `src/lib` may import `src/mocks` too
 */
export const appBoundaries = ({ routes, mocksInLib = false }) =>
  defineConfig(
    SAMPLES_ONLY_IN_MOCKS,
    layers(
      [
        { type: 'routes', pattern: routes },
        { type: 'feature', pattern: 'src/features/*', capture: ['module'] },
        { type: 'ui', pattern: 'src/ui' },
        { type: 'lib', pattern: 'src/lib' },
        { type: 'mocks', pattern: 'src/mocks' },
      ],
      [
        { from: { file: { categories: 'composition' } }, allow: { to: any('lib') } },
        allow('routes', any('routes', 'feature', 'ui', 'lib', 'mocks')),
        allow('feature', [
          ...own('feature'),
          { element: { type: 'feature', fileInternalPath: 'index.{ts,tsx}' } },
          ...any('ui', 'lib'),
        ]),
        allow('ui', any('ui', 'lib')),
        allow('lib', any('lib', ...(mocksInLib ? ['mocks'] : []))),
        allow('mocks', any('mocks', 'lib')),
      ],
    ),
  );
