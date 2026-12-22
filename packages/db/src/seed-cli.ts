import { createSamples } from '@uplink/contracts/samples';
import { createDatabase } from './client.ts';
import { requireDatabaseUrl } from './cli-env.ts';
import { assertSeedAllowed, SeedRefusedError, seedSamples } from './seed/seed.ts';

const samples = createSamples(new Date());
try {
  assertSeedAllowed(process.env.NODE_ENV, samples);
} catch (error) {
  if (!(error instanceof SeedRefusedError)) throw error;
  console.error(error.message);
  process.exit(1);
}
const { db, close } = createDatabase({
  url: requireDatabaseUrl(),
  maxConnections: 1,
  applicationName: 'seed',
  onConnectionError: (error) => {
    console.error(`Database connection failed: ${error.name}`);
  },
});
try {
  await seedSamples(db, samples);
  console.info('Sample data is in place.');
} finally {
  await close();
}
