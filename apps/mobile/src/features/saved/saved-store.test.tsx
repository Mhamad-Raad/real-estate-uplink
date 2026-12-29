import { act, renderHook } from '@testing-library/react-native';
import { storage } from '@/lib/storage';
import { MAX_SAVED, parseSaved, removeFrom, toggleIn, useSaved } from './saved-store';

const NOW = new Date('2026-12-22T10:00:00Z');

describe('the saved list', () => {
  it('reads nothing when nothing was stored or the text is broken', () => {
    expect(parseSaved(undefined)).toEqual([]);
    expect(parseSaved('{not json')).toEqual([]);
    expect(parseSaved('{"code":"UPL-0001"}')).toEqual([]);
  });

  it('keeps the good entries and drops broken ones and repeats', () => {
    const stored = JSON.stringify([
      { code: 'UPL-0002', savedAt: '2026-12-21T10:00:00Z' },
      { code: 'not a code', savedAt: '2026-12-21T10:00:00Z' },
      { code: 'UPL-0003' },
      { code: 'UPL-0002', savedAt: '2026-12-20T10:00:00Z' },
      null,
    ]);
    expect(parseSaved(stored)).toEqual([{ code: 'UPL-0002', savedAt: '2026-12-21T10:00:00Z' }]);
  });

  it('adds at the top, takes out a house already there, and stops at the limit', () => {
    const one = toggleIn([], 'UPL-0001', NOW);
    expect(one).toEqual([{ code: 'UPL-0001', savedAt: NOW.toISOString() }]);
    expect(toggleIn(one, 'UPL-0002', NOW).map(({ code }) => code)).toEqual([
      'UPL-0002',
      'UPL-0001',
    ]);
    expect(toggleIn(one, 'UPL-0001', NOW)).toEqual([]);
    const full = Array.from({ length: MAX_SAVED }, (_, i) => ({
      code: `UPL-${String(i + 1000)}`,
      savedAt: NOW.toISOString(),
    }));
    const added = toggleIn(full, 'UPL-9999', NOW);
    expect(added).toHaveLength(MAX_SAVED);
    expect(added[0]?.code).toBe('UPL-9999');
    expect(removeFrom(one, 'UPL-0001')).toEqual([]);
  });
});

describe('useSaved', () => {
  beforeEach(() => {
    storage.clearAll();
  });

  it('saves, keeps on the phone and removes', async () => {
    const { result } = await renderHook(() => useSaved());
    expect(result.current.houses).toEqual([]);
    await act(() => {
      result.current.toggle('UPL-0001');
    });
    expect(result.current.isSaved('UPL-0001')).toBe(true);
    expect(parseSaved(storage.getString('saved-houses'))[0]?.code).toBe('UPL-0001');
    await act(() => {
      result.current.remove('UPL-0001');
    });
    expect(result.current.isSaved('UPL-0001')).toBe(false);
  });

  it('never loses a tap made right after another', async () => {
    const { result } = await renderHook(() => useSaved());
    await act(() => {
      result.current.toggle('UPL-0001');
      result.current.toggle('UPL-0002');
    });
    expect(result.current.houses.map(({ code }) => code)).toEqual(['UPL-0002', 'UPL-0001']);
  });
});
