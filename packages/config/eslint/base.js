import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { NO_DOUBLE_CAST } from './restricted-syntax.js';

const TESTS = ['**/*.test.{ts,tsx,js}', '**/tests/**'];

/** The database package is for the API only; `apiBoundaries` lifts this where the API needs it. */
export const NO_DATABASE_PACKAGE = {
  regex: '^@uplink/db(/|$)',
  message: 'Only the API uses @uplink/db. Apps and packages go through the API.',
};

/** @returns {import('eslint').Linter.RuleEntry} */
const sizeLimit = (/** @type {number} */ max) => [
  'error',
  { max, skipBlankLines: true, skipComments: true },
];

/** Rules for every TypeScript package. Type-aware, so each package needs a tsconfig.json. */
export const base = defineConfig(
  { ignores: ['dist/**', 'coverage/**', '.next/**', '.expo/**', '.turbo/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-expect-error': { descriptionFormat: '^: .+https://\\S+' },
        },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
      'no-restricted-syntax': ['error', NO_DOUBLE_CAST],
    },
  },
  {
    rules: {
      eqeqeq: 'error',
      'max-lines': sizeLimit(300),
      'max-lines-per-function': sizeLimit(50),
      'no-console': 'error',
      'no-empty': ['error', { allowEmptyCatch: false }],
      'no-restricted-imports': ['error', { patterns: [NO_DATABASE_PACKAGE] }],
    },
  },
  // Markup is longer than logic, so components get more room.
  { files: ['**/*.tsx'], rules: { 'max-lines-per-function': sizeLimit(100) } },
  { files: TESTS, rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' } },
  prettier,
);

/** Rules for plain Node scripts and config files, which print to the terminal. */
export const scripts = defineConfig(...base, {
  languageOptions: { globals: globals.node },
  rules: { 'no-console': 'off' },
});
