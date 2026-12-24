import { describe, expect, it } from 'vitest';
import { addressSubject } from './address-subject.ts';

describe('addressSubject', () => {
  it('keeps an IPv4 address as it is', () => {
    expect(addressSubject('203.0.113.7')).toBe('203.0.113.7');
  });

  it('groups IPv6 addresses by their /64, however they are written', () => {
    const subject = '2001:db8:85a3:0::/64';
    expect(addressSubject('2001:db8:85a3::1')).toBe(subject);
    expect(addressSubject('2001:0DB8:85A3:0000:ffff:ffff:ffff:ffff')).toBe(subject);
    expect(addressSubject('2001:db8:85a3:0:1:2:3:4%eth0')).toBe(subject);
    expect(addressSubject('2001:db8:85a3:1::1')).toBe('2001:db8:85a3:1::/64');
    expect(addressSubject('::1')).toBe('0:0:0:0::/64');
    expect(addressSubject('fe80::')).toBe('fe80:0:0:0::/64');
  });

  it('counts an IPv4 address written as IPv6 as the IPv4 address', () => {
    expect(addressSubject('::ffff:192.0.2.1')).toBe('192.0.2.1');
    expect(addressSubject('::FFFF:c000:0201')).toBe('192.0.2.1');
    expect(addressSubject('0:0:0:0:0:ffff:192.0.2.1')).toBe('192.0.2.1');
  });

  it('reads an IPv4 tail that is not a mapped address as IPv6', () => {
    expect(addressSubject('64:ff9b::192.0.2.1')).toBe('64:ff9b:0:0::/64');
  });
});
