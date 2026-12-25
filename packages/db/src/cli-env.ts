/**
 * Reads the owner's database address, which migrations and the seed use, or stops with a clear
 * message. The API itself uses DATABASE_URL, a login that owns nothing.
 */
export const requireMigrationUrl = () => {
  const url = process.env.DATABASE_MIGRATION_URL;
  if (url === undefined || url === '') {
    console.error(
      'DATABASE_MIGRATION_URL is not set. Copy .env.example to .env and run `pnpm db:up`.',
    );
    process.exit(1);
  }
  return url;
};
