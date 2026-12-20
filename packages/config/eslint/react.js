import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';

/** Hook rules, including the ones the React Compiler relies on. */
export const react = defineConfig({
  files: ['**/*.{ts,tsx}'],
  extends: [reactHooks.configs.flat.recommended],
});
