import { createSamples } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { assertSeedAllowed, SeedRefusedError, type SeedTarget } from './seed.ts';

const local: SeedTarget = {
  nodeEnv: 'development',
  databaseUrl: 'postgres://uplink:uplink@127.0.0.1:55432/uplink',
  seedSamples: undefined,
};
const remote = 'postgres://uplink:secret@db.internal:5432/uplink';

/** A call that seeding would make, ready for `expect(...).toThrow()`. */
const seeding =
  (target: SeedTarget, samples = createSamples()) =>
  () => {
    assertSeedAllowed(target, samples);
  };

describe('assertSeedAllowed', () => {
  it.each([
    'postgres://u:p@localhost:5432/uplink',
    'postgres://u:p@127.0.0.1:5432/uplink',
    'postgres://u:p@[::1]:5432/uplink',
  ])('lets the samples into a database on this computer: %s', (databaseUrl) => {
    for (const nodeEnv of [undefined, 'development', 'test']) {
      expect(seeding({ ...local, nodeEnv, databaseUrl })).not.toThrow();
    }
  });

  it('seeds a database on another machine only when SEED_SAMPLES=yes says so', () => {
    const target = { ...local, databaseUrl: remote };
    expect(seeding(target)).toThrow('SEED_SAMPLES=yes');
    expect(seeding({ ...target, seedSamples: 'true' })).toThrow(SeedRefusedError);
    expect(seeding({ ...target, seedSamples: 'yes' })).not.toThrow();
  });

  it('does not count an address that names its server in the query as local', () => {
    for (const query of ['?host=db.internal', '?hostaddr=10.0.0.5']) {
      const databaseUrl = `${local.databaseUrl}${query}`;
      expect(seeding({ ...local, databaseUrl })).toThrow('SEED_SAMPLES=yes');
    }
  });

  it('refuses an address that is not a URL, without repeating it', () => {
    const databaseUrl = 'postgres://uplink:hunter2@[not-a-host:5432/uplink';
    expect(seeding({ ...local, databaseUrl })).toThrow(
      'DATABASE_MIGRATION_URL is not a valid URL.',
    );
    try {
      assertSeedAllowed({ ...local, databaseUrl }, createSamples());
    } catch (error) {
      expect(String(error)).not.toContain('hunter2');
    }
  });

  it('never seeds production, whatever else is set', () => {
    for (const databaseUrl of [local.databaseUrl, remote]) {
      const target = { nodeEnv: 'production', databaseUrl, seedSamples: 'yes' };
      expect(seeding(target)).toThrow('production');
    }
  });

  it('refuses a phone number outside the fake range', () => {
    const samples = createSamples();
    const [first] = samples.submissions;
    if (first === undefined) throw new Error('The samples have submissions.');
    samples.submissions[0] = { ...first, ownerPhone: '+9647701234567' };
    expect(seeding(local, samples)).toThrow('fake range');
  });

  it('refuses a row that is not marked as a sample', () => {
    const samples = createSamples();
    const [first] = samples.leads;
    if (first === undefined) throw new Error('The samples have leads.');
    samples.leads[0] = { ...first, isSample: false };
    expect(seeding(local, samples)).toThrow('isSample');
  });
});
