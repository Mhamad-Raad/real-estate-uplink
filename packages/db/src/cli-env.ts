/** Reads the database address for the command-line scripts, or stops with a clear message. */
export const requireDatabaseUrl = () => {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    console.error('DATABASE_URL is not set. Copy .env.example to .env and run `pnpm db:up`.');
    process.exit(1);
  }
  return url;
};
