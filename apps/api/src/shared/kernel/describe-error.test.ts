import { describe, expect, it } from 'vitest';
import { describeError } from './describe-error.ts';

const PHONE = '+9647501234567';

class FakeDatabaseError extends Error {
  readonly severity = 'ERROR';
  readonly code = '23505';
  readonly constraint = 'leads_phone_unique';
  readonly table = 'leads';
  readonly detail = `Key (phone)=(${PHONE}) already exists.`;
}

class FakeQueryError extends Error {
  readonly query = 'insert into "leads" ("phone") values ($1)';
  readonly params = [PHONE];
}

describe('describeError', () => {
  it('keeps the SQL and the driver codes of a failed query, not its values', () => {
    const cause = new FakeDatabaseError(`duplicate key value, (${PHONE})`);
    const error = new FakeQueryError(`Failed query: insert…\nparams: ${PHONE}`, { cause });
    const description = describeError(error);
    expect(description).toMatchObject({
      type: 'Error',
      query: 'insert into "leads" ("phone") values ($1)',
      code: '23505',
      constraint: 'leads_phone_unique',
      table: 'leads',
    });
    expect(description.frames?.length).toBeGreaterThan(0);
    expect(JSON.stringify(description)).not.toContain(PHONE);
  });

  it('keeps the code of a failed connection', () => {
    const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED',
    });
    const error = new FakeQueryError('Failed query: select 1\nparams: ', { cause });
    expect(describeError(error)).toMatchObject({ type: 'Error', code: 'ECONNREFUSED' });
  });

  it('drops the message of a database error, which can repeat values', () => {
    const description = describeError(new FakeDatabaseError(`invalid input: "${PHONE}"`));
    expect(description).toMatchObject({ code: '23505', table: 'leads' });
    expect(JSON.stringify(description)).not.toContain(PHONE);
  });

  it('keeps the message of our own errors', () => {
    expect(describeError(new TypeError('bad state'))).toMatchObject({
      type: 'TypeError',
      message: 'bad state',
    });
  });

  it('describes a thrown value that is not an error by its type only', () => {
    expect(describeError(PHONE)).toEqual({ type: 'string' });
  });
});
