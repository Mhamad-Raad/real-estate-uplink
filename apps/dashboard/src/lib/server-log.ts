/**
 * Structured logs for the dashboard's server: one JSON line per entry on stdout, with the same
 * shape as the API's (`time`, `level`, `service`, `msg`), so both read alike in the server logs.
 * Fields are ones we build ourselves; any whose name can hold personal data or secrets is
 * replaced, as in the API.
 */
type Level = 'info' | 'warn' | 'error';
type Fields = Readonly<Record<string, string | number | boolean | null>>;

export type ServerLog = (level: Level, msg: string, fields?: Fields) => void;

const PRIVATE_FIELDS = new Set([
  'authorization',
  'cookie',
  'password',
  'token',
  'secret',
  'phone',
  'email',
  'name',
  'ip',
]);

const cleaned = (fields: Fields) =>
  Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      PRIVATE_FIELDS.has(key) ? '[private]' : value,
    ]),
  );

export const createServerLog =
  (write: (line: string) => void, now: () => Date = () => new Date()): ServerLog =>
  (level, msg, fields = {}) => {
    const entry = {
      ...cleaned(fields),
      time: now().toISOString(),
      level,
      service: 'dashboard',
      msg,
    };
    write(`${JSON.stringify(entry)}\n`);
  };

export const serverLog: ServerLog = createServerLog((line) => process.stdout.write(line));
