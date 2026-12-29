import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { HouseTab } from './house-tab';
import { usePhotoOrder } from './tabs/use-photo-order';

const CODE = 'UPL-0001';

const wrapperFor = (api: SampleApi) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <TranslatorProvider locale="en" words={messages.en}>
        <UplinkApiProvider api={api}>{children}</UplinkApiProvider>
      </TranslatorProvider>
    );
  };

/** Whether closing the tab now would make the browser ask first. */
const asksOnClose = () => {
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  return unload.defaultPrevented;
};

describe('unsaved edits in the house editor', () => {
  it('asks before leaving a tab with typed changes, and not once they are saved', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    render(<HouseTab code={CODE} tab="prices" />, { wrapper: wrapperFor(api) });
    const ours = await screen.findByRole('textbox', { name: 'Price through us' });
    expect(asksOnClose()).toBe(false);
    fireEvent.change(ours, { target: { value: '1000' } });
    await waitFor(() => {
      expect(asksOnClose()).toBe(true);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(asksOnClose()).toBe(false);
    });
  });

  it('keeps what was typed when the reload after a conflict fails', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    render(<HouseTab code={CODE} tab="prices" />, { wrapper: wrapperFor(api) });
    const ours = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Price through us' });
    fireEvent.change(ours, { target: { value: '1000' } });
    api.controls.setFailure('VERSION_CONFLICT');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reload' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText('Someone else saved this house first')).toBeTruthy();
    expect(ours.value).toBe('1000');
  });

  it('asks before leaving the photos in a new order, and not once it is undone', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    if (!house) throw new Error(`No sample house ${CODE}.`);
    const { result } = renderHook(() => usePhotoOrder(house, () => Promise.resolve(house)), {
      wrapper: wrapperFor(api),
    });
    expect(asksOnClose()).toBe(false);
    act(() => {
      result.current.move(0, 1);
    });
    expect(asksOnClose()).toBe(true);
    act(() => {
      result.current.undo();
    });
    expect(asksOnClose()).toBe(false);
  });
});
