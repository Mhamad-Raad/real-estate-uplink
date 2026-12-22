/** What may be logged about an error: never a value that was sent or stored. */
export type ErrorDescription = {
  readonly type: string;
  readonly message?: string;
  readonly code?: string;
  readonly query?: string;
  readonly constraint?: string;
  readonly table?: string;
  readonly column?: string;
  readonly frames?: readonly string[];
};

const fieldOf = (value: unknown, name: string): string | undefined => {
  if (typeof value !== 'object' || value === null || !(name in value)) return undefined;
  const field = (value as Record<string, unknown>)[name];
  return typeof field === 'string' && field !== '' ? field : undefined;
};

/** Only the call frames of a stack: its first lines repeat the message. */
const framesOf = (error: Error) =>
  error.stack
    ?.split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '));

const defined = (fields: Record<string, string | readonly string[] | undefined>) =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

/** PostgreSQL's own errors: their messages can repeat values (`invalid input syntax: "…"`). */
const databaseFields = (error: unknown) =>
  defined({
    code: fieldOf(error, 'code'),
    constraint: fieldOf(error, 'constraint'),
    table: fieldOf(error, 'table'),
    column: fieldOf(error, 'column'),
  });

const isDatabaseError = (error: unknown) => fieldOf(error, 'severity') !== undefined;

/**
 * Describes an error for the logs without the values it may carry. A failed query has its SQL in
 * `query`, the values in `params` and the driver error in `cause`: only the SQL text and the
 * driver's codes and names are kept.
 */
export const describeError = (error: unknown): ErrorDescription => {
  if (!(error instanceof Error)) return { type: typeof error };
  const frames = framesOf(error);
  const query = fieldOf(error, 'query');
  if (query !== undefined && 'params' in error) {
    const cause = error.cause;
    const type = cause instanceof Error ? cause.name : error.name;
    const fields = isDatabaseError(cause)
      ? databaseFields(cause)
      : defined({ code: fieldOf(cause, 'code') });
    return { type, query, ...fields, ...defined({ frames }) };
  }
  if (isDatabaseError(error))
    return { type: error.name, ...databaseFields(error), ...defined({ frames }) };
  return {
    type: error.name,
    message: error.message,
    ...defined({ code: fieldOf(error, 'code'), frames }),
  };
};
