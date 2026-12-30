/**
 * Runs once when a server starts, never during `next build` (which also runs as production), so a
 * misconfigured server stops at start-up instead of serving sample data.
 */
export const register = async () => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { assertApiConfig } = await import('./src/lib/api-config');
  assertApiConfig();
  const { assertMediaConfig } = await import('./src/lib/media-config');
  assertMediaConfig();
};
