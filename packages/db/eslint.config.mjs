import { base } from '@uplink/config/eslint';

export default [
  { ignores: ['migrations/**'] },
  ...base,
  // Command-line entry points print to the terminal.
  { files: ['src/*-cli.ts', 'src/cli-env.ts'], rules: { 'no-console': 'off' } },
];
