import type { Logger } from '../kernel/logger.ts';

const GRACE_MS = 10_000;

/**
 * Runs `close` once on SIGTERM or SIGINT (a deploy or Ctrl+C), then exits. If closing hangs, the
 * process exits anyway after a grace period.
 */
export const onShutdown = (logger: Logger, close: () => Promise<void>) => {
  let closing = false;
  const stop = (signal: NodeJS.Signals) => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'shutting down');
    setTimeout(() => {
      logger.error({ graceMs: GRACE_MS }, 'shutdown took too long');
      process.exit(1);
    }, GRACE_MS).unref();
    close().then(
      () => process.exit(0),
      (error: unknown) => {
        logger.error(
          { error: error instanceof Error ? error.message : 'unknown' },
          'shutdown failed',
        );
        process.exit(1);
      },
    );
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
};
