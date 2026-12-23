import { describe, expect, it } from 'vitest';
import { resolveClientIp } from './client-ip.ts';

describe('resolveClientIp', () => {
  it('uses the socket address when not behind our proxy, ignoring X-Forwarded-For', () => {
    expect(resolveClientIp({ trustProxy: false }, '198.51.100.1', '203.0.113.7')).toBe(
      '203.0.113.7',
    );
  });

  it('uses the entry our proxy appended, not ones the client sent', () => {
    expect(
      resolveClientIp({ trustProxy: true }, '1.2.3.4, 198.51.100.1,203.0.113.9', '10.0.0.2'),
    ).toBe('203.0.113.9');
    expect(resolveClientIp({ trustProxy: true }, '2001:db8::1', undefined)).toBe('2001:db8::1');
  });

  it('gives null for a missing or malformed address', () => {
    expect(resolveClientIp({ trustProxy: true }, undefined, '10.0.0.2')).toBeNull();
    expect(resolveClientIp({ trustProxy: true }, 'not-an-ip', undefined)).toBeNull();
    expect(resolveClientIp({ trustProxy: false }, undefined, undefined)).toBeNull();
  });
});
