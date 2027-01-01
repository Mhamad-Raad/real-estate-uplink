import { isLocalAddress } from '../../packages/db/src/local-address.ts';

// The demo migrates, seeds and starts servers, so it must never do that to a real server. It runs
// this first, with the same settings file and environment as the servers. Names only: a value may
// hold a password.

/** The ports of the local services, as infra/docker/compose.local.yml gives them. */
const portsOf = (env) => ({
  database: env.UPLINK_DB_PORT || '55432',
  storage: env.UPLINK_S3_PORT || '59000',
  mail: env.UPLINK_SMTP_PORT || '51025',
});

const ADDRESSES = [
  ['DATABASE_URL', 'database'],
  ['DATABASE_MIGRATION_URL', 'database'],
  ['S3_ENDPOINT', 'storage'],
  ['MEDIA_PUBLIC_ORIGIN', 'storage'],
  ['SMTP_URL', 'mail'],
];

/** Another port on this computer may be a tunnel to a real server, so only the service's own counts. */
const isOurService = (value, port) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return isLocalAddress(url) && url.port === port && !url.searchParams.has('port');
};

/** The settings that lead away from the local services. Empty ones count as missing, as in the API. */
export const remoteSettings = (env) => {
  const ports = portsOf(env);
  return [
    ...(env.NODE_ENV === 'production' ? ['NODE_ENV'] : []),
    ...ADDRESSES.filter(
      ([name, service]) => env[name] && !isOurService(env[name], ports[service]),
    ).map(([name]) => name),
  ];
};

/** Whether Docker runs here: by a socket of this computer. A network address may be a tunnel too. */
export const isLocalDocker = (host) => /^(unix|npipe):\/\//.test(host);

if (import.meta.main) {
  const names = remoteSettings(process.env);
  if (names.length > 0) {
    process.stderr.write(
      `The demo uses only the local services of \`pnpm db:up\`. These settings lead elsewhere: ${names.join(', ')}.\n` +
        'Change them in .env or in this terminal, then try again. Nothing was started.\n',
    );
    process.exit(1);
  }
  // For the demo, which does not read the settings file itself.
  process.stdout.write(portsOf(process.env).storage);
}
