import { act, renderHook } from '@testing-library/react-native';
import { useSendKey } from './use-send-key';

describe('useSendKey', () => {
  it('keeps the key for the same answers and makes a new one when they change', async () => {
    const { result, rerender } = await renderHook(
      ({ answers }: { readonly answers: string }) => useSendKey(answers),
      { initialProps: { answers: 'a' } },
    );
    const first = result.current;
    expect(first).toMatch(/^[A-Za-z0-9]{32}$/);
    await act(async () => {
      await rerender({ answers: 'a' });
    });
    expect(result.current).toBe(first);
    await act(async () => {
      await rerender({ answers: 'b' });
    });
    expect(result.current).not.toBe(first);
  });
});
