import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { UplinkApiProvider, useStaffListing } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { HouseTab } from './house-tab';
import { useListingForm } from './form/use-listing-form';
import { pricesSlice } from './tabs/prices-values';
import { usePhotoOrder } from './tabs/use-photo-order';

const CODE = 'UPL-0001';

const wrapperFor = (api: SampleApi) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <TranslatorProvider locale="en" words={messages.en}>
        <StaffRoleProvider staff={undefined}>
          <UplinkApiProvider api={api}>{children}</UplinkApiProvider>
        </StaffRoleProvider>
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

  it('keeps what is typed while a save runs, on top of what was saved', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    render(<HouseTab code={CODE} tab="prices" />, { wrapper: wrapperFor(api) });
    const ours = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Price through us' });
    api.controls.setLatency(60);
    fireEvent.change(ours, { target: { value: '1000' } });
    const save = screen.getByRole('button', { name: 'Save changes' });
    fireEvent.click(save);
    await waitFor(() => {
      expect(save.getAttribute('aria-disabled')).toBe('true');
    });
    fireEvent.change(ours, { target: { value: '1100' } });
    await waitFor(() => {
      expect(save.getAttribute('aria-disabled')).toBeNull();
    });
    expect(ours.value).toBe('1100');
    expect(asksOnClose()).toBe(true);
    expect(screen.queryByText('Someone else saved this house first')).toBeNull();
    fireEvent.click(save);
    await waitFor(() => {
      expect(asksOnClose()).toBe(false);
    });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    expect(house?.price.ours).toBe(110_000);
  });

  it('keeps only the field typed again, and shows the others as they were saved', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    render(<HouseTab code={CODE} tab="prices" />, { wrapper: wrapperFor(api) });
    const ours = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Price through us' });
    const official = screen.getByRole<HTMLInputElement>('textbox', { name: 'Official price' });
    api.controls.setLatency(60);
    fireEvent.change(official, { target: { value: '900,000' } });
    fireEvent.change(ours, { target: { value: '1000' } });
    const save = screen.getByRole('button', { name: 'Save changes' });
    fireEvent.click(save);
    await waitFor(() => {
      expect(save.getAttribute('aria-disabled')).toBe('true');
    });
    fireEvent.change(ours, { target: { value: '1100' } });
    await waitFor(() => {
      expect(official.value).toBe('900000');
    });
    expect(ours.value).toBe('1100');
    fireEvent.change(ours, { target: { value: '1000' } });
    await waitFor(() => {
      expect(asksOnClose()).toBe(false);
    });
  });

  it('keeps an amount the save left out when its choice comes back meanwhile', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    if (!house) throw new Error(`No sample house ${CODE}.`);
    const useLoadedForm = () => {
      const { data = house } = useStaffListing(house.id);
      return useListingForm(data, pricesSlice, () => Promise.resolve(house));
    };
    const { result } = renderHook(useLoadedForm, { wrapper: wrapperFor(api) });
    const choose = (kind: 'cash' | 'rent') => {
      act(() => {
        result.current.form.setValue('price.terms.kind', kind, { shouldDirty: true });
      });
    };
    api.controls.setLatency(60);
    choose('rent');
    act(() => {
      result.current.form.setValue('price.terms.deposit', '500', { shouldDirty: true });
    });
    choose('cash');
    await act(() => result.current.submit());
    await waitFor(() => {
      expect(result.current.isSaving).toBe(true);
    });
    choose('rent');
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(result.current.form.getValues('price.terms')).toMatchObject({
      kind: 'rent',
      deposit: '500',
    });
  });

  it('keeps a photo moved while the order is being saved', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    if (!house) throw new Error(`No sample house ${CODE}.`);
    const useLoadedOrder = () => {
      const { data = house } = useStaffListing(house.id);
      return usePhotoOrder(data, () => Promise.resolve(house));
    };
    const { result } = renderHook(useLoadedOrder, { wrapper: wrapperFor(api) });
    act(() => {
      result.current.move(0, 1);
    });
    api.controls.setLatency(60);
    act(() => {
      result.current.save();
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(true);
    });
    act(() => {
      result.current.move(0, 2);
    });
    const arranged = result.current.order.map(({ id }) => id);
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(result.current.order.map(({ id }) => id)).toEqual(arranged);
    expect(result.current.isChanged).toBe(true);
    expect(result.current.trouble).toBeNull();
  });

  it('sees no conflict in the older house the page still shows right after a save', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    if (!house) throw new Error(`No sample house ${CODE}.`);
    const { result } = renderHook(() => usePhotoOrder(house, () => Promise.resolve(house)), {
      wrapper: wrapperFor(api),
    });
    api.controls.setLatency(150);
    act(() => {
      result.current.move(0, 1);
    });
    act(() => {
      result.current.save();
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(true);
    });
    act(() => {
      result.current.move(0, 2);
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(result.current.trouble).toBeNull();
    expect(result.current.isChanged).toBe(true);
  });

  it('keeps a new photo order through a reload after someone changed the price', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const [house] = (await api.staff.listListings({ code: CODE }, {})).items;
    if (!house) throw new Error('No sample house');
    const read = () => api.staff.getListing(house.id);
    const useLoadedOrder = () => {
      const { data = house, refetch } = useStaffListing(house.id);
      return usePhotoOrder(data, async () => (await refetch()).data);
    };
    const { result } = renderHook(useLoadedOrder, { wrapper: wrapperFor(api) });
    const ids = () => result.current.order.map(({ id }) => id);
    act(() => {
      result.current.move(0, 1);
    });
    const moved = ids();
    const price = { ...house.price, ours: house.price.ours - 100 };
    await api.staff.setListingPrices(house.id, { version: house.version, price });
    act(() => {
      result.current.save();
    });
    await waitFor(() => {
      expect(result.current.trouble).toBe('conflict');
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(result.current.trouble).toBeNull();
    });
    expect(ids()).toEqual(moved);
    act(() => {
      result.current.save();
    });
    await waitFor(async () => {
      expect((await read()).photos.map(({ id }) => id)).toEqual(moved);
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
