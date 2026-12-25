import { createHmac } from 'node:crypto';

// The auth library keeps backup codes as one value it can read back, and checks a code by
// looking it up in that list. We give it keyed hashes instead: the sign-in step hashes the code
// before handing it over, so the list never holds a usable code. A list it writes back after a
// code is used holds hashes already, which pass through as they are.
const CODE = /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/;

export const createBackupCodeHasher = (secret: string) => {
  const hashCode = (code: string) =>
    createHmac('sha256', secret).update(`backup-code:${code}`).digest('base64url');
  const toStored = (value: string) => (CODE.test(value) ? hashCode(value) : value);
  return {
    hashCode,
    storage: {
      encrypt: (json: string) => {
        const parsed: unknown = JSON.parse(json);
        if (!Array.isArray(parsed)) throw new Error('Backup codes must be a list');
        return Promise.resolve(JSON.stringify(parsed.map((item) => toStored(String(item)))));
      },
      decrypt: (stored: string) => Promise.resolve(stored),
    },
  };
};
