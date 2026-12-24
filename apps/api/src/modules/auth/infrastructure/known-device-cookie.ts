import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { KnownDevices } from '../application/ports.ts';
import { KNOWN_DEVICE_SECONDS } from '../domain/session-policy.ts';
import { subkey } from './secret-keys.ts';

export type KnownDeviceOptions = {
  readonly secret: string;
  readonly secureCookies: boolean;
};

// Sent only to the sign-in routes, never readable by page scripts, never sent from other sites.
const PATH = '/v1/staff/auth';
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const EPOCH = /^\d{1,9}$/;

const cookieName = (secure: boolean) =>
  secure ? '__Secure-uplink.known_device' : 'uplink.known_device';

const valueOf = (header: string | null, name: string) => {
  for (const part of header?.split(';') ?? []) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
};

/**
 * `<staff id>.<device id>.<epoch>.<signature>`. The signature is an HMAC with its own key from
 * AUTH_SECRET, so only the API can make one; the epoch lets the member forget every device.
 */
export const createKnownDeviceCookies = ({
  secret,
  secureCookies,
}: KnownDeviceOptions): KnownDevices => {
  const key = subkey(secret, 'known-device');
  const name = cookieName(secureCookies);
  const sign = (payload: string) => createHmac('sha256', key).update(payload).digest('base64url');
  const attributes = [
    `Path=${PATH}`,
    `Max-Age=${String(KNOWN_DEVICE_SECONDS)}`,
    'HttpOnly',
    'SameSite=Strict',
    ...(secureCookies ? ['Secure'] : []),
  ].join('; ');
  return {
    read: (cookies) => {
      const parts = valueOf(cookies.header, name)?.split('.') ?? [];
      if (parts.length !== 4) return null;
      const [staffId = '', deviceId = '', epoch = '', signature = ''] = parts;
      if (!ID.test(staffId) || !ID.test(deviceId) || !EPOCH.test(epoch)) return null;
      const expected = Buffer.from(sign(`${staffId}.${deviceId}.${epoch}`));
      const given = Buffer.from(signature);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      return { staffId, deviceId, epoch: Number(epoch) };
    },
    remember: (member) => {
      const payload = `${member.id}.${randomBytes(18).toString('base64url')}.${String(member.deviceEpoch)}`;
      return [`${name}=${payload}.${sign(payload)}; ${attributes}`];
    },
  };
};
