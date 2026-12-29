import pg from 'pg';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { installJobQueue, JOB_QUEUE_SCHEMA } from '../src/job-queue.ts';

const QUEUE = 'job-queue-test';

// The API's login, as the worker and the API start pg-boss: they never change its schema.
const boss = new PgBoss({
  connectionString: inject('appDatabaseUrl'),
  schema: JOB_QUEUE_SCHEMA,
  migrate: false,
  supervise: false,
  schedule: false,
  max: 2,
});
const app = new pg.Client({ connectionString: inject('appDatabaseUrl') });

beforeAll(async () => {
  await boss.start();
  await app.connect();
});
afterAll(async () => {
  await boss.stop({ graceful: false });
  await app.end();
});

const codeOf = async (call: Promise<unknown>) => {
  const failure: unknown = await call.then(
    () => undefined,
    (error: unknown) => error,
  );
  return typeof failure === 'object' && failure !== null && 'code' in failure ? failure.code : null;
};

describe('the job queue', () => {
  it('lets the app role make a queue, send a job, take it and finish it', async () => {
    await boss.createQueue(QUEUE);
    const id = await boss.send(QUEUE, { n: 1 });
    const [job] = await boss.fetch<{ n: number }>(QUEUE);
    expect(job?.id).toBe(id);
    expect(job?.data).toEqual({ n: 1 });
    if (job === undefined) throw new Error('no job');
    const result = await boss.complete(QUEUE, job);
    expect(result.affected).toBe(1);
  });

  it('keeps the app role from changing the schema or the stored commands', async () => {
    await expect(
      codeOf(app.query(`create table ${JOB_QUEUE_SCHEMA}.extra (id int)`)),
    ).resolves.toBe('42501');
    await expect(
      codeOf(app.query(`insert into ${JOB_QUEUE_SCHEMA}.bam (name) values ('x')`)),
    ).resolves.toBe('42501');
    await expect(
      codeOf(app.query(`update ${JOB_QUEUE_SCHEMA}.version set version = version`)),
    ).resolves.toBe('42501');
  });

  it('installs again without a change', async () => {
    await expect(installJobQueue(inject('databaseUrl'))).resolves.toBeUndefined();
  });
});
