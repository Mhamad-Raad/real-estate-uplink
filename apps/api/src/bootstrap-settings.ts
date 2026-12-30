import { settingsValuesSchema } from '@uplink/contracts';
import { parseArgs } from 'node:util';
import { EnvError, loadEnv } from './config/env.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { systemClock } from './shared/kernel/clock.ts';
import { describeError } from './shared/kernel/describe-error.ts';
import { DomainError } from './shared/kernel/errors.ts';
import { wireSettingsBootstrap } from './wiring.ts';

// Writes the settings of a new database, once, with the API's own login. The app and the Settings
// screen work only after it. It refuses once any setting exists, so running it again is safe.
const USAGE = `Usage:
  bootstrap-settings --list-cities
  bootstrap-settings --phone +964… --whatsapp +964… --email name@example.com \\
    --min-ios 1.0.0 --min-android 1.0.0 --usd-to-iqd 1500 --city <id> [--city <id> …]
Cities show in the app in the order given; each needs a centre and a map view (Areas page).`;

/** Our own messages are safe to print; a database error's may repeat the values it was sent. */
class ScriptError extends Error {}

const OPTIONS = {
  'list-cities': { type: 'boolean' },
  phone: { type: 'string' },
  whatsapp: { type: 'string' },
  email: { type: 'string' },
  'min-ios': { type: 'string' },
  'min-android': { type: 'string' },
  'usd-to-iqd': { type: 'string' },
  city: { type: 'string', multiple: true },
} as const;

const readArguments = () => {
  try {
    return parseArgs({ options: OPTIONS, strict: true }).values;
  } catch (error) {
    // An unknown or unfinished option; its message may repeat what was typed.
    if (error instanceof TypeError) throw new ScriptError(USAGE);
    throw error;
  }
};

const valuesOf = (given: ReturnType<typeof readArguments>) => {
  const parsed = settingsValuesSchema.safeParse({
    contact: { phone: given.phone, whatsapp: given.whatsapp, email: given.email },
    minSupportedVersion: { ios: given['min-ios'], android: given['min-android'] },
    usdToIqd: Number(given['usd-to-iqd']),
    featureFlags: {},
    cityIds: given.city,
  });
  if (parsed.success) return parsed.data;
  const fields = parsed.error.issues.map(({ path }) => path.join('.'));
  throw new ScriptError(`Missing or not valid: ${[...new Set(fields)].join(', ')}\n${USAGE}`);
};

const run = async () => {
  const given = readArguments();
  const values = given['list-cities'] === true ? null : valuesOf(given);
  const env = loadEnv(process.env);
  const database = connectDatabase(
    env,
    'api',
    createLogger({ level: env.LOG_LEVEL, service: 'api' }),
  );
  try {
    const { listReadyCities, bootstrapSettings } = wireSettingsBootstrap(database.db, systemClock);
    if (values === null) {
      for (const { id, name } of await listReadyCities()) {
        process.stdout.write(`${id}  ${name.en ?? name.ckb}\n`);
      }
      return;
    }
    await bootstrapSettings(values);
    process.stdout.write('The settings are written. Change them on the Settings screen.\n');
  } finally {
    await database.close();
  }
};

try {
  await run();
} catch (error) {
  const safe =
    error instanceof EnvError || error instanceof ScriptError || error instanceof DomainError;
  const message = safe ? error.message : JSON.stringify(describeError(error));
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
