import { hkdfSync } from 'node:crypto';

/**
 * One key per use, derived from AUTH_SECRET, so a key leaked from one use (or one library) says
 * nothing about the others.
 */
export const subkey = (secret: string, use: string) =>
  Buffer.from(hkdfSync('sha256', secret, 'uplink-staff-auth', use, 32)).toString('base64url');
