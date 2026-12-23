import { base, NO_DATABASE_PACKAGE, react } from '@uplink/config/eslint';

/** @type {import('eslint').Linter.Config[]} */
export default [
  ...base,
  ...react,
  {
    // The hooks and the port must work with any adapter, so they never reach into the sample one.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/sample/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/sample', '**/sample/**', '@uplink/contracts/samples'],
              message: 'Only the sample adapter uses sample data.',
            },
            // Setting this rule replaces the shared list, so the database ban is repeated here.
            NO_DATABASE_PACKAGE,
          ],
        },
      ],
    },
  },
];
