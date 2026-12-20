import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveLocale, saveTheme } from './save-preferences';

const { set } = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: () => Promise.resolve({ set }) }));

describe('saving preferences', () => {
  beforeEach(() => {
    set.mockClear();
  });

  it('saves a known language in a cookie only the server reads', async () => {
    await saveLocale('ar');
    expect(set).toHaveBeenCalledWith(
      'locale',
      'ar',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
  });

  it('refuses an unknown language or theme and writes nothing', async () => {
    await expect(saveLocale('fr')).rejects.toThrow();
    await expect(saveLocale({ toString: () => 'ckb' })).rejects.toThrow();
    await expect(saveTheme('sepia')).rejects.toThrow();
    expect(set).not.toHaveBeenCalled();
  });
});
