import { base } from '@uplink/config/eslint';

export default [
  ...base,
  // The test tour scripts print what they did to the terminal.
  { files: ['scripts/**'], rules: { 'no-console': 'off' } },
];
