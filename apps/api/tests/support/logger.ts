import type { Logger } from '../../src/shared/kernel/logger.ts';

export type LogLine = {
  readonly level: string;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly message: string;
};

/** A logger that keeps its lines in memory, with child bindings merged in. */
export const memoryLogger = (lines: LogLine[] = [], bindings: Record<string, unknown> = {}) => {
  const write = (level: string) => (fields: Readonly<Record<string, unknown>>, message: string) => {
    lines.push({ level, fields: { ...bindings, ...fields }, message });
  };
  const logger: Logger = {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    fatal: write('fatal'),
    child: (more) => memoryLogger(lines, { ...bindings, ...more }).logger,
  };
  return { lines, logger };
};
