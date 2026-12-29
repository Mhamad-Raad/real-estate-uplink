// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createServerLog } from './server-log';

describe('serverLog', () => {
  it('writes one JSON line in the API shape and hides private fields', () => {
    const lines: string[] = [];
    const log = createServerLog(
      (line) => lines.push(line),
      () => new Date('2026-12-24T10:00:00Z'),
    );
    log('error', 'The API could not be reached', { requestId: 'r1', cookie: 'a=b', level: 'x' });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.endsWith('\n')).toBe(true);
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      time: '2026-12-24T10:00:00.000Z',
      level: 'error',
      service: 'dashboard',
      msg: 'The API could not be reached',
      requestId: 'r1',
      cookie: '[private]',
    });
  });
});
