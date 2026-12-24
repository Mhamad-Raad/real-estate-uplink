import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './argon2-password-hasher.ts';
import { createBackupCodeHasher } from './backup-code-storage.ts';

describe('Argon2id passwords', () => {
  it('checks the right password and refuses a wrong one', async () => {
    const hash = await hashPassword('a long pass phrase');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash).not.toContain('a long pass phrase');
    expect(await verifyPassword({ hash, password: 'a long pass phrase' })).toBe(true);
    expect(await verifyPassword({ hash, password: 'a long pass phrasE' })).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('refuses anything that is not one of its hashes', async () => {
    expect(await verifyPassword({ hash: 'plain-text', password: 'plain-text' })).toBe(false);
  });
});

describe('backup code storage', () => {
  const { hashCode, storage } = createBackupCodeHasher('a-secret-of-thirty-two-characters!');

  it('stores hashes only, and keeps hashes it gets back as they are', async () => {
    const stored = await storage.encrypt(JSON.stringify(['ABCDE-12345', 'fghij-67890']));
    expect(stored).not.toContain('ABCDE-12345');
    const hashes: unknown = JSON.parse(await storage.decrypt(stored));
    expect(hashes).toEqual([hashCode('ABCDE-12345'), hashCode('fghij-67890')]);
    expect(await storage.encrypt(JSON.stringify([hashCode('ABCDE-12345')]))).toBe(
      JSON.stringify([hashCode('ABCDE-12345')]),
    );
  });

  it('gives different hashes for another secret', () => {
    const other = createBackupCodeHasher('another-secret-of-thirty-two-chars');
    expect(other.hashCode('ABCDE-12345')).not.toBe(hashCode('ABCDE-12345'));
  });
});
