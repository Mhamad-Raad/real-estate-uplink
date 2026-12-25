type LogMethod = (fields: Readonly<Record<string, unknown>>, message: string) => void;

/** What the app needs from a logger. Fields must never hold personal data. */
export type Logger = {
  readonly debug: LogMethod;
  readonly info: LogMethod;
  readonly warn: LogMethod;
  readonly error: LogMethod;
  readonly fatal: LogMethod;
  readonly child: (bindings: Readonly<Record<string, unknown>>) => Logger;
};
