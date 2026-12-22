import { base, react } from '@uplink/config/eslint';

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
          ],
        },
      ],
    },
  },
];
