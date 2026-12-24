import { describe, expect, it } from 'vitest';
import { resolveClientIp } from './client-ip.ts';

describe('resolveClientIp', () => {
  it('uses the socket address when not behind our proxy, ignoring X-Forwarded-For', () => {
    expect(resolveClientIp({ proxyHops: 0 }, '198.51.100.1', '203.0.113.7')).toBe('203.0.113.7');
  });

  it('uses the entry our proxy appended, not ones the client sent', () => {
    expect(resolveClientIp({ proxyHops: 1 }, '1.2.3.4, 198.51.100.1,203.0.113.9', '10.0.0.2')).toBe(
      '203.0.113.9',
    );
    expect(resolveClientIp({ proxyHops: 1 }, '2001:db8::1', undefined)).toBe('2001:db8::1');
  });

  it('counts back one entry per proxy of ours', () => {
    const chain = '1.2.3.4, 198.51.100.1, 203.0.113.9';
    expect(resolveClientIp({ proxyHops: 2 }, chain, '10.0.0.2')).toBe('198.51.100.1');
    // Fewer entries than proxies: the request skipped one of them, so the address is unknown.
    expect(resolveClientIp({ proxyHops: 2 }, '203.0.113.9', '10.0.0.2')).toBeNull();
  });

  it('gives null for a missing or malformed address', () => {
    expect(resolveClientIp({ proxyHops: 1 }, undefined, '10.0.0.2')).toBeNull();
    expect(resolveClientIp({ proxyHops: 1 }, 'not-an-ip', undefined)).toBeNull();
    expect(resolveClientIp({ proxyHops: 0 }, undefined, undefined)).toBeNull();
  });
});
