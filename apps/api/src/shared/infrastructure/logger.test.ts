import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger.ts';

const capture = () => {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      done();
    },
  });
  return { lines, logger: createLogger({ level: 'info', service: 'api', destination }) };
};

describe('createLogger', () => {
  it('writes JSON lines with the service and level name', () => {
    const { lines, logger } = capture();
    logger.info({ route: '/health' }, 'request done');
    expect(lines[0]).toMatchObject({
      level: 'info',
      service: 'api',
      route: '/health',
      msg: 'request done',
    });
  });

  it('hides personal data and secrets, also when nested', () => {
    const { lines, logger } = capture();
    logger.warn(
      {
        phone: '+9647501234567',
        lead: { name: 'Customer', ownerPhone: '+9647700000000' },
        request: { headers: { authorization: 'Bearer abc' } },
        submission: { installId: 'install-secret-1' },
      },
      'careless call',
    );
    const text = JSON.stringify(lines[0]);
    expect(text).not.toContain('+964');
    expect(text).not.toContain('Customer');
    expect(text).not.toContain('install-secret-1');
    expect(text).not.toContain('Bearer');
  });

  it('gives children their bindings', () => {
    const { lines, logger } = capture();
    logger.child({ requestId: 'r-1' }).error({}, 'failed');
    expect(lines[0]).toMatchObject({ requestId: 'r-1', level: 'error' });
  });
});
