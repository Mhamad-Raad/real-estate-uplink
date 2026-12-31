import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  queryKeys,
  UplinkApiProvider,
  useCancelTourImport,
  useStaffTour,
  useStartTourImport,
  useTourImport,
} from '../src/index.ts';
import { createPauses, roomsOnTheirWay } from '../src/react/media-pauses.ts';
import { createSampleApi } from '../src/sample/index.ts';

const HOUSE = sampleListingId(3);

const setup = () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <UplinkApiProvider api={api} queryClient={client}>
      {children}
    </UplinkApiProvider>
  );
  const { result } = renderHook(
    () => ({
      tourImport: useTourImport(HOUSE),
      tour: useStaffTour(HOUSE),
      start: useStartTourImport(HOUSE),
      cancel: useCancelTourImport(HOUSE),
    }),
    { wrapper },
  );
  return { api, client, result };
};

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('the import of a house', () => {
  it('fails to start at once when offline, instead of being held back', async () => {
    const { api, result } = setup();
    api.controls.setFailure('NETWORK');
    onlineManager.setOnline(false);
    act(() => {
      result.current.start.mutate(FIXTURE_XML);
    });
    await waitFor(() => {
      expect(result.current.start.error).toMatchObject({ code: 'NETWORK' });
    });
  });

  it('shows its new tour once every room is done', async () => {
    const { api, client, result } = setup();
    await waitFor(() => {
      expect(result.current.tour.data).toBeNull();
    });
    const plan = await act(() => result.current.start.mutateAsync(FIXTURE_XML));
    await waitFor(() => {
      expect(result.current.tourImport.data?.status).toBe('running');
    });
    for (const { roomId } of plan.files) {
      const upload = await api.staff.startTourRoomUpload(plan.import.id, roomId, { bytes: 4 });
      for (const { url } of upload.parts) await api.staff.sendUploadPart(url, new Blob(['pack']));
      await api.staff.completeUpload(upload.media.id);
    }
    const look = () =>
      act(() => client.refetchQueries({ queryKey: queryKeys.staff.tourImport(HOUSE) }));
    await look();
    await look();
    await waitFor(() => {
      expect(result.current.tour.data?.scenes).toHaveLength(plan.files.length);
    });
    expect(result.current.tourImport.data?.status).toBe('finished');
  });

  it('shows a cancelled import at once', async () => {
    const { result } = setup();
    const plan = await act(() => result.current.start.mutateAsync(FIXTURE_XML));
    await act(() => result.current.cancel.mutateAsync(plan.import.id));
    await waitFor(() => {
      expect(result.current.tourImport.data?.status).toBe('cancelled');
    });
  });

  it('is read again soon while a room is worked on, seldom while it waits, then never', async () => {
    const { api } = setup();
    const { import: waiting } = await api.staff.startTourImport(HOUSE, { panoXml: FIXTURE_XML });
    const [first, ...others] = waiting.rooms;
    if (first === undefined) throw new Error('No rooms');
    const pause = (tourImport: typeof waiting | null) =>
      createPauses()({ data: roomsOnTheirWay(tourImport), error: null }, 0);
    expect(pause(null)).toBe(false);
    expect(pause(waiting)).toBe(15_000);
    const working = { ...first, status: 'processing' as const };
    expect(pause({ ...waiting, rooms: [working, ...others] })).toBe(3000);
    const stuck = waiting.rooms.map((room) => ({ ...room, status: 'failed' as const }));
    expect(pause({ ...waiting, rooms: stuck })).toBe(15_000);
    expect(pause({ ...waiting, status: 'finished', rooms: [] })).toBe(false);
  });
});
