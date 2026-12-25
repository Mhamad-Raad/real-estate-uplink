import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createKnownDeviceCookies } from './known-device-cookie.ts';

const secret = randomBytes(32).toString('base64url');
const member = { id: '0194c5f1-7a3b-7c00-8000-000000000001', deviceEpoch: 3 };
const header = (write: string) => ({ header: write.split(';', 1)[0] ?? null });

describe('known-device cookies', () => {
  it('reads back what it wrote', () => {
    const devices = createKnownDeviceCookies({ secret, secureCookies: false });
    const [write = ''] = devices.remember(member);
    expect(devices.read(header(write))).toMatchObject({ staffId: member.id, epoch: 3 });
  });

  it('uses the __Secure- name and the Secure flag in production, and only reads that name', () => {
    const secure = createKnownDeviceCookies({ secret, secureCookies: true });
    const [write = ''] = secure.remember(member);
    expect(write).toMatch(/^__Secure-uplink\.known_device=/);
    expect(write).toContain('; Secure');
    const plain = write.replace('__Secure-', '');
    expect(secure.read(header(plain))).toBeNull();
  });

  it('refuses a changed value, another key, or a malformed cookie', () => {
    const devices = createKnownDeviceCookies({ secret, secureCookies: false });
    const [write = ''] = devices.remember(member);
    const changed = write.replace('.3.', '.4.');
    expect(devices.read(header(changed))).toBeNull();
    const other = createKnownDeviceCookies({ secret: `${secret}-other`, secureCookies: false });
    expect(other.read(header(write))).toBeNull();
    for (const value of ['', 'a.b.c', 'a.b.c.d.e', 'x.y.notanumber.sig']) {
      expect(devices.read({ header: `uplink.known_device=${value}` })).toBeNull();
    }
    expect(devices.read({ header: null })).toBeNull();
  });

  it('gives each sign-in a new device id', () => {
    const devices = createKnownDeviceCookies({ secret, secureCookies: false });
    const [first = ''] = devices.remember(member);
    const [second = ''] = devices.remember(member);
    expect(devices.read(header(first))?.deviceId).not.toBe(devices.read(header(second))?.deviceId);
  });
});
