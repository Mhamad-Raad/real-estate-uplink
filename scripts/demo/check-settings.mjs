import { isLocalAddress } from '../../packages/db/src/local-address.ts';

// The demo migrates, seeds and starts servers, so it must never do that to a real server. It runs
// this first, with the same settings file and environment as the servers. Names only: a value may
// hold a password.

const ADDRESSES = [
  'DATABASE_URL',
  'DATABASE_MIGRATION_URL',
  'S3_ENDPOINT',
  'MEDIA_PUBLIC_ORIGIN',
  'SMTP_URL',
];

/** The settings that lead away from this computer. Empty ones count as missing, as in the API. */
export const remoteSettings = (env) => [
  ...(env.NODE_ENV === 'production' ? ['NODE_ENV'] : []),
  ...ADDRESSES.filter((name) => {
    const value = env[name];
    if (value === undefined || value === '') return false;
    return !URL.canParse(value) || !isLocalAddress(new URL(value));
  }),
];

if (import.meta.main) {
  const names = remoteSettings(process.env);
  if (names.length > 0) {
    process.stderr.write(
      `The demo runs only on this computer. These settings lead elsewhere: ${names.join(', ')}.\n` +
        'Change them in .env or in this terminal, then try again. Nothing was started.\n',
    );
    process.exit(1);
  }
}
