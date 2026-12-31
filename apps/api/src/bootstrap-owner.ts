import { lineSchema, staffEmailSchema } from '@uplink/contracts';
import { parseArgs } from 'node:util';
import { EnvError, loadEnv } from './config/env.ts';
import { createBackground } from './shared/infrastructure/background.ts';
import { connectDatabase } from './shared/infrastructure/database.ts';
import { createLogger } from './shared/infrastructure/logger.ts';
import { createSmtpMailer } from './shared/infrastructure/smtp-mailer.ts';
import { systemClock } from './shared/kernel/clock.ts';
import { describeError } from './shared/kernel/describe-error.ts';
import { DomainError } from './shared/kernel/errors.ts';
import { wireAuth } from './wiring.ts';

// `pnpm --filter @uplink/api bootstrap-owner --name "…" --email "…"`, once per database, on the
// server. It runs as the database owner (DATABASE_MIGRATION_URL), makes the first owner and emails
// them a link to choose a password. It refuses once any owner exists.
const USAGE = 'Usage: bootstrap-owner --name "Full Name" --email owner@example.com';

/** Our own messages are safe to print; a database error's may repeat the values it was sent. */
class ScriptError extends Error {}

const readInput = () => {
  const { values } = parseArgs({
    options: { name: { type: 'string' }, email: { type: 'string' } },
    strict: true,
  });
  const name = lineSchema(100).safeParse(values.name);
  const email = staffEmailSchema.safeParse(values.email);
  if (!name.success || !email.success) throw new ScriptError(USAGE);
  return { name: name.data, email: email.data };
};

const run = async () => {
  const migrationUrl = process.env.DATABASE_MIGRATION_URL;
  if (migrationUrl === undefined || migrationUrl === '') {
    throw new ScriptError(
      'Set DATABASE_MIGRATION_URL: the first owner is made as the database owner.',
    );
  }
  const input = readInput();
  // The one script that runs as the owner: it takes the login itself, as the settings refuse it.
  const env = loadEnv({
    ...process.env,
    DATABASE_URL: migrationUrl,
    DATABASE_MIGRATION_URL: undefined,
  });
  const logger = createLogger({ level: env.LOG_LEVEL, service: 'api' });
  const database = connectDatabase(env, 'api', logger);
  const mailer = createSmtpMailer({ url: env.SMTP_URL, from: env.MAIL_FROM });
  const background = createBackground(logger);
  try {
    const auth = wireAuth({ db: database.db, env, logger, mailer, background, clock: systemClock });
    const owner = await auth.owner.bootstrapOwner(input);
    process.stdout.write(`Owner ${owner.id} made.\n`);
    try {
      await auth.owner.sendInvite(owner);
    } catch (error) {
      // The owner row stays; a password reset from the sign-in page sends a new link.
      throw new ScriptError(
        `The set-password email failed (${JSON.stringify(describeError(error))}). ` +
          'Fix the mail settings, then ask for a password reset from the sign-in page.',
      );
    }
    await background.drain();
    process.stdout.write('The set-password email was sent.\n');
  } finally {
    mailer.close();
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
