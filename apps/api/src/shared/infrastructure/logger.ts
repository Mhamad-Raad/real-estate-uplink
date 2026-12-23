import { pino, type DestinationStream, type LevelWithSilent } from 'pino';
import type { Logger } from '../kernel/logger.ts';

// Names of fields that can hold personal data or secrets. Redacted wherever they appear, so a
// careless log call still writes nothing private. Redaction matches exact names, so log fields are
// always camelCase (`ownerPhone`, never `owner_phone`): log objects we build ourselves, never
// database rows or request bodies.
const PRIVATE_FIELDS = [
  'authorization',
  'cookie',
  'password',
  'token',
  'secret',
  'phone',
  'ownerPhone',
  'ownerName',
  'email',
  'name',
  'ip',
  'installId',
];

const redactPaths = PRIVATE_FIELDS.flatMap((field) => [field, `*.${field}`, `*.*.${field}`]);

export type LoggerOptions = {
  readonly level: LevelWithSilent;
  readonly service: 'api' | 'worker';
  readonly destination?: DestinationStream;
};

/** JSON lines on stdout with ISO times; `pnpm dev:api` pretty-prints them. */
export const createLogger = ({ level, service, destination }: LoggerOptions): Logger => {
  const options = {
    level,
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: redactPaths, censor: '[private]' },
    formatters: { level: (label: string) => ({ level: label }) },
  };
  return destination === undefined ? pino(options) : pino(options, destination);
};
