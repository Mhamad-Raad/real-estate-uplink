import { act, renderHook, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiProvider, useStaffTour } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { createTranslator } from '@uplink/i18n/messages';
import type { StaffTour } from '@uplink/contracts';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { useTourEditor } from './use-tour-editor';

const setUp = async () => {
  const api = createSampleApi();
  const page = await api.staff.listListings({ q: 'UPL-0001' }, { limit: 10 });
  const listing = page.items.find(({ code }) => code === 'UPL-0001');
  if (!listing) throw new Error('The samples have UPL-0001.');
  const first = await api.staff.getTour(listing.id);
  if (!first) throw new Error('UPL-0001 has a tour.');
  const client = createQueryClient();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <I18nextProvider i18n={createTranslator('en')}>
      <UplinkApiProvider api={api} queryClient={client}>
        {children}
      </UplinkApiProvider>
    </I18nextProvider>
  );
  return { api, listingId: listing.id, first, wrapper };
};

/** The editor over the tour as the page reads it, so saves flow back through the cache. */
const useLoadedEditor = (listingId: string, first: StaffTour) => {
  const tour = useStaffTour(listingId);
  return useTourEditor(listingId, tour.data ?? first, async () => (await tour.refetch()).data);
};

describe('useTourEditor', () => {
  it('is clean again after a save, with the text as the server stored it', async () => {
    const { listingId, first, wrapper } = await setUp();
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby ' });
    });
    expect(result.current.isDirty).toBe(true);
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isDirty).toBe(false);
    });
    expect(result.current.draft.scenes[0]?.name.en).toBe('Lobby');
  });

  it('sees no conflict in the older tour the page still shows right after a save', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result } = renderHook(
      () => useTourEditor(listingId, first, () => Promise.resolve(first)),
      { wrapper },
    );
    const rename = (text: string) => {
      act(() => {
        result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text });
      });
    };
    api.controls.setLatency(150);
    rename('Lobby');
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(true);
    });
    rename('Lobby two');
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(result.current.hasConflict).toBe(false);
    expect(result.current.draft.scenes[0]?.name.en).toBe('Lobby two');
  });

  it('reports a version conflict and takes the newer tour on reload', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    // Someone else changes the tour after this page read it.
    await api.staff.changeTourStatus(listingId, { version: first.version, status: 'draft' });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby' });
    });
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.hasConflict).toBe(true);
    });
    await act(async () => {
      await result.current.onReload();
    });
    expect(result.current.hasConflict).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it('never saves over a newer tour that arrives while there are changes', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result, rerender } = renderHook(
      ({ tour }) => useTourEditor(listingId, tour, () => Promise.resolve(tour)),
      {
        wrapper,
        initialProps: { tour: first },
      },
    );
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby' });
    });
    const newer = await api.staff.changeTourStatus(listingId, {
      version: first.version,
      status: 'draft',
    });
    rerender({ tour: newer });
    expect(result.current.hasConflict).toBe(true);
    expect(result.current.isDirty).toBe(true);
  });

  it('takes a newer tour quietly when nothing is changed', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result, rerender } = renderHook(
      ({ tour }) => useTourEditor(listingId, tour, () => Promise.resolve(tour)),
      {
        wrapper,
        initialProps: { tour: first },
      },
    );
    const newer = await api.staff.changeTourStatus(listingId, {
      version: first.version,
      status: 'draft',
    });
    rerender({ tour: newer });
    expect(result.current.hasConflict).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it('takes the version of its own publish or hide, and keeps what was typed meanwhile', async () => {
    const { listingId, first, wrapper } = await setUp();
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    act(() => {
      result.current.onChangeStatus('draft');
    });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby' });
    });
    await waitFor(() => {
      expect(result.current.isChangingStatus).toBe(false);
    });
    expect(result.current.hasConflict).toBe(false);
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isDirty).toBe(false);
    });
    expect(result.current.hasConflict).toBe(false);
    expect(result.current.draft.scenes[0]?.name.en).toBe('Lobby');
  });

  it('does not save during its own publish or hide, nor the other way round', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { staff } = api;
    const soon = () => new Promise((resolve) => setTimeout(resolve, 100));
    const [save, change] = [staff.saveTour.bind(staff), staff.changeTourStatus.bind(staff)];
    const saveTour = vi.spyOn(staff, 'saveTour').mockImplementation(async (...args) => {
      await soon();
      return save(...args);
    });
    const changeTourStatus = vi
      .spyOn(staff, 'changeTourStatus')
      .mockImplementation(async (...args) => {
        await soon();
        return change(...args);
      });
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    act(() => {
      result.current.onChangeStatus('draft');
    });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby' });
    });
    await waitFor(() => {
      expect(result.current.isChangingStatus).toBe(true);
    });
    expect(result.current.canSave).toBe(false);
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isChangingStatus).toBe(false);
    });
    expect(saveTour).not.toHaveBeenCalled();
    expect(result.current.canSave).toBe(true);
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(true);
    });
    act(() => {
      result.current.onChangeStatus('published');
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(changeTourStatus).toHaveBeenCalledTimes(1);
    expect(result.current.hasConflict).toBe(false);
  });

  it('drops the conflict once the newer tour is taken', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result, rerender } = renderHook(
      ({ tour }) => useTourEditor(listingId, tour, () => Promise.resolve(tour)),
      { wrapper, initialProps: { tour: first } },
    );
    const newer = await api.staff.changeTourStatus(listingId, {
      version: first.version,
      status: 'draft',
    });
    act(() => {
      result.current.onChangeStatus('draft');
    });
    await waitFor(() => {
      expect(result.current.hasConflict).toBe(true);
    });
    rerender({ tour: newer });
    expect(result.current.hasConflict).toBe(false);
  });

  it('saves a draft with a room no door leads to, and nothing with a room without a name', async () => {
    const { api, listingId, first, wrapper } = await setUp();
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    const doorsTo = (id: string) =>
      result.current.draft.scenes.flatMap((scene) =>
        scene.links.flatMap(({ to }, index) => (to === id ? [{ sceneId: scene.id, index }] : [])),
      );
    act(() => {
      for (const door of doorsTo('kitchen'))
        result.current.dispatch({ type: 'removeLink', ...door });
    });
    expect(result.current.problems).toContainEqual({ kind: 'unreachable', sceneId: 'kitchen' });
    expect(result.current.problems.every(({ kind }) => kind === 'unreachable')).toBe(true);
    expect(result.current.canSave).toBe(true);
    act(() => {
      result.current.onSave();
    });
    await waitFor(() => {
      expect(result.current.isDirty).toBe(false);
    });
    const saved = await api.staff.getTour(listingId);
    expect(saved?.scenes.some(({ links }) => links.some(({ to }) => to === 'kitchen'))).toBe(false);
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'ckb', text: '' });
    });
    expect(result.current.canSave).toBe(false);
  });

  it('keeps what was typed while a save was running', async () => {
    const { listingId, first, wrapper } = await setUp();
    const { result } = renderHook(() => useLoadedEditor(listingId, first), { wrapper });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby' });
    });
    act(() => {
      result.current.onSave();
    });
    act(() => {
      result.current.dispatch({ type: 'rename', sceneId: 'hall', locale: 'en', text: 'Lobby two' });
    });
    await waitFor(() => {
      expect(result.current.isSaving).toBe(false);
    });
    expect(result.current.draft.scenes[0]?.name.en).toBe('Lobby two');
    expect(result.current.isDirty).toBe(true);
    expect(result.current.hasConflict).toBe(false);
  });
});
