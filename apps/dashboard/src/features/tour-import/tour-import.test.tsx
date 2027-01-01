import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createQueryClient, UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { StaffListing } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { ImportPanel } from './import-panel';
import { FIXTURE_XML, pickedExport } from './testing';

type UiModule = typeof Ui;
vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

const words = messages.en.dashboardTourImport;
/** Longer than the pause between two looks at an import. */
const PREPARED = { timeout: 12_000 };
const LONG = { timeout: 45_000 };

beforeEach(() => {
  Object.defineProperty(HTMLInputElement.prototype, 'webkitdirectory', {
    value: false,
    writable: true,
    configurable: true,
  });
});
afterEach(() => {
  Reflect.deleteProperty(HTMLInputElement.prototype, 'webkitdirectory');
  vi.mocked(toast.success).mockClear();
  vi.restoreAllMocks();
});

const setup = async (tour: 'none' | 'draft' | 'published' = 'none') => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const houses = (await api.staff.listListings({}, { limit: 50 })).items;
  const listing = houses.find(({ tourId }) => tourId === null);
  if (listing === undefined) throw new Error('No sample house without a tour');
  const show = (house: StaffListing = listing, shownApi: SampleApi = api) =>
    render(
      <TranslatorProvider locale="en" words={messages.en}>
        <StaffRoleProvider staff={undefined}>
          <UplinkApiProvider api={shownApi} queryClient={createQueryClient()}>
            <ImportPanel listing={house} tour={tour === 'none' ? null : { status: tour }} />
          </UplinkApiProvider>
        </StaffRoleProvider>
      </TranslatorProvider>,
    );
  return { api, listing, show };
};

const pick = async (files: readonly File[]) => {
  await screen.findByRole('button', { name: /^Choose the/ });
  const input = document.querySelector('input[data-kind="tour-folder"]');
  if (input === null) throw new Error('No folder input');
  fireEvent.change(input, { target: { files } });
};

/** Every part waits until it is let go. */
const holdParts = (api: SampleApi) => {
  const { sendUploadPart } = api.staff;
  let letGo: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  const staff = {
    ...api.staff,
    sendUploadPart: async (...args: Parameters<typeof sendUploadPart>) => {
      await held;
      return sendUploadPart(...args);
    },
  };
  return { api: { ...api, staff }, letGo };
};

/** Loses the first parts: each of the two rooms asks for new links once before it gives up. */
const dropParts = (api: SampleApi): SampleApi => {
  const send = api.staff.sendUploadPart.bind(api.staff);
  let drops = 4;
  const sendUploadPart = (...args: Parameters<typeof send>) => {
    drops -= 1;
    return drops >= 0 ? Promise.reject(new UplinkApiError('NETWORK', 'no')) : send(...args);
  };
  return { ...api, staff: { ...api.staff, sendUploadPart } };
};

describe('adding a tour from a folder', () => {
  it('sends the rooms, prepares them and builds the draft', async () => {
    const { api, listing, show } = await setup();
    show();
    await pick(pickedExport());
    const rooms = await screen.findByRole('list', { name: words.rooms });
    expect(within(rooms).getAllByRole('listitem')).toHaveLength(2);
    // The button that had the focus is gone.
    expect(document.activeElement?.textContent).toBe(words.add);
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.finished);
    }, PREPARED);
    expect((await api.staff.getTour(listing.id))?.scenes).toHaveLength(2);
  }, 20_000);

  it('asks before the page is left while rooms go up, and shows how far they are', async () => {
    const { api, show, listing } = await setup();
    const held = holdParts(api);
    show(listing, held.api);
    await pick(pickedExport());
    expect(await screen.findByText(words.keepOpen)).toBeTruthy();
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(true);
    expect(screen.getByRole('progressbar', { name: words.progress })).toBeTruthy();
    held.letGo();
    expect(await screen.findByText(words.canLeave, undefined, PREPARED)).toBeTruthy();
  }, 20_000);

  it.each([
    ['a folder without a tour', pickedExport('a/b/c'), words.problems.no_tour],
    ['a file it cannot read', pickedExport('output', '<html/>'), words.problems.pano_xml_invalid],
  ])('says what is wrong with %s', async (_, files, text) => {
    const { api, listing, show } = await setup();
    show();
    await pick(files);
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    expect(await api.staff.getTourImport(listing.id)).toBeNull();
  });

  it('goes on by itself once the import can be read again', async () => {
    const { api, listing, show } = await setup();
    const { sendUploadPart, getTourImport } = api.staff;
    let isBroken = false;
    const offline = () => Promise.reject(new UplinkApiError('NETWORK', 'no'));
    const staff = {
      ...api.staff,
      sendUploadPart: (...args: Parameters<typeof sendUploadPart>) =>
        isBroken ? offline() : sendUploadPart(...args),
      getTourImport: (...args: Parameters<typeof getTourImport>) =>
        isBroken ? offline() : getTourImport(...args),
    };
    show(listing, { ...api, staff });
    await screen.findByRole('button', { name: words.pick });
    isBroken = true;
    await pick(pickedExport());
    await waitFor(() => {
      expect(screen.getAllByText(words.roomProblems.offline)).toHaveLength(2);
    });
    // The browser never says "online": only the server could not be reached.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    isBroken = false;
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.finished);
    }, LONG);
  }, 60_000);

  it('goes on by itself after a short drop that no read noticed', async () => {
    const { api, listing, show } = await setup();
    show(listing, dropParts(api));
    await pick(pickedExport());
    await waitFor(() => {
      expect(screen.getAllByText(words.roomProblems.offline)).toHaveLength(2);
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.finished);
    }, LONG);
  }, 60_000);

  it('goes on by itself in a hidden tab, where the import is not read by its own clock', async () => {
    const { api, listing, show } = await setup();
    show(listing, dropParts(api));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await pick(pickedExport());
    await waitFor(() => {
      expect(screen.getAllByText(words.roomProblems.offline)).toHaveLength(2);
    });
    await waitFor(() => {
      expect(screen.queryAllByText(words.roomProblems.offline)).toHaveLength(0);
      expect(screen.getByText(words.canLeave)).toBeTruthy();
    }, LONG);
  }, 60_000);

  it('keeps the place for trouble in reach of screen readers while there is none', async () => {
    const { api, listing, show } = await setup();
    await api.staff.startTourImport(listing.id, { panoXml: FIXTURE_XML });
    show();
    await screen.findByText(words.stopped);
    const places = screen.getAllByRole('status');
    expect(
      places.some(({ textContent, className }) => textContent === '' && className === 'sr-only'),
    ).toBe(true);
  });

  it('says what is wrong with an empty pano.xml, and with a house archived meanwhile', async () => {
    const { api, listing, show } = await setup();
    const refused = new UplinkApiError('VALIDATION_FAILED', 'no', {
      details: { rule: 'listing_archived' },
    });
    const staff = { ...api.staff, startTourImport: () => Promise.reject(refused) };
    show(listing, { ...api, staff });
    await pick(pickedExport('output', ''));
    expect((await screen.findByRole('alert')).textContent).toBe(words.problems.pano_xml_invalid);
    await pick(pickedExport());
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(words.archived);
    });
  });

  it('takes a folder that is dropped, and says so when files are', async () => {
    const { show } = await setup();
    show();
    const text = await screen.findByText(words.drop);
    const item = { kind: 'file', webkitGetAsEntry: () => ({ isDirectory: false, isFile: true }) };
    const drop = createEvent.drop(text, { dataTransfer: { types: ['Files'], items: [item] } });
    fireEvent(text, drop);
    // Or the browser would open the file in place of the page.
    expect(drop.defaultPrevented).toBe(true);
    expect((await screen.findByRole('alert')).textContent).toBe(words.problems.not_a_folder);
  });

  it('sends nothing when files are missing, and leaves no import behind', async () => {
    const { api, listing, show } = await setup();
    const started = vi.spyOn(api.staff, 'startTourRoomUpload');
    show();
    await pick(pickedExport().filter((_, index) => index !== 20));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Files missing from the folder: 1');
    await waitFor(async () => {
      expect((await api.staff.getTourImport(listing.id))?.status).toBe('cancelled');
    });
    expect(started).not.toHaveBeenCalled();
    // The words stay with the picker, for the next folder.
    expect(screen.getByRole('alert').textContent).toContain('Files missing from the folder: 1');
  });

  it('goes on after a reload with the same folder only, without sending rooms twice', async () => {
    const { api, listing, show } = await setup();
    const plan = await api.staff.startTourImport(listing.id, { panoXml: FIXTURE_XML });
    const [first, second] = plan.import.rooms;
    if (!first || !second) throw new Error('No rooms');
    const { media, parts } = await api.staff.startTourRoomUpload(plan.import.id, first.id, {
      bytes: 5,
    });
    await api.staff.sendUploadPart(parts[0]?.url ?? '', new Blob(['12345']));
    await api.staff.completeUpload(media.id);
    const started = vi.spyOn(api.staff, 'startTourRoomUpload');
    show();
    expect(await screen.findByText(words.stopped)).toBeTruthy();
    await pick(pickedExport('other', FIXTURE_XML.replace('Bedroom /', 'Another house /')));
    expect((await screen.findByRole('alert')).textContent).toBe(words.problems.import_running);
    expect(started).not.toHaveBeenCalled();
    await pick(pickedExport().filter((_, index) => index !== 20));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Nothing more was sent');
    });
    await pick(pickedExport());
    await waitFor(() => {
      expect(started.mock.calls.map(([, roomId]) => roomId)).toEqual([second.id]);
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.finished);
    }, PREPARED);
  }, 20_000);

  it('tries a room again that was not sent', async () => {
    const { api, listing, show } = await setup();
    const send = api.staff.sendUploadPart;
    let isBroken = true;
    const staff = {
      ...api.staff,
      sendUploadPart: (...args: Parameters<typeof send>) =>
        isBroken ? Promise.reject(new UplinkApiError('BAD_REQUEST', 'no')) : send(...args),
    };
    show(listing, { ...api, staff });
    await pick(pickedExport());
    const buttons = await screen.findAllByRole('button', { name: /^Try .+ again$/ });
    expect(screen.getAllByText(words.roomProblems.failed)).toHaveLength(2);
    expect(
      screen.getByText('Rooms with a problem: 2. See the list.').closest('[role=status]'),
    ).toBeTruthy();
    isBroken = false;
    const [button] = buttons;
    if (button === undefined) throw new Error('No button');
    fireEvent.click(button);
    await waitFor(() => {
      expect(screen.getAllByText(words.roomProblems.failed)).toHaveLength(1);
    }, PREPARED);
    // The focus stayed on the row, whose button is gone.
    expect(document.activeElement?.tagName).toBe('LI');
  }, 20_000);

  it('shows an import under way beside a tour without being asked', async () => {
    const { api, listing, show } = await setup('published');
    await api.staff.startTourImport(listing.id, { panoXml: FIXTURE_XML });
    show();
    expect(await screen.findByText(words.stopped)).toBeTruthy();
    expect(screen.getByText(words.customersKeep)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.open })).toBeNull();
  });

  it('says so when a room could not be prepared again', async () => {
    const { api, listing, show } = await setup();
    const plan = await api.staff.startTourImport(listing.id, { panoXml: FIXTURE_XML });
    const rooms = plan.import.rooms.map((room, index) =>
      index === 0
        ? {
            ...room,
            status: 'failed' as const,
            failure: 'processing_failed' as const,
            mediaId: room.id,
          }
        : { ...room, status: 'ready' as const },
    );
    const staff = {
      ...api.staff,
      getTourImport: () => Promise.resolve({ ...plan.import, rooms }),
      retryMedia: () => Promise.reject(new UplinkApiError('INTERNAL', 'no')),
    };
    show(listing, { ...api, staff });
    fireEvent.click(await screen.findByRole('button', { name: /^Try .+ again$/ }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(words.problems.failed);
    });
  });

  it('stops after asking, and the sending with it', async () => {
    const { api, listing, show } = await setup();
    show(listing, holdParts(api).api);
    await pick(pickedExport());
    fireEvent.click(await screen.findByRole('button', { name: words.cancel }));
    fireEvent.click(await screen.findByRole('button', { name: words.cancelConfirm }));
    expect(await screen.findByRole('button', { name: words.pick })).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith(words.cancelled);
    expect((await api.staff.getTourImport(listing.id))?.status).toBe('cancelled');
    expect(document.activeElement?.textContent).toBe(words.add);
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(false);
  });
});

describe('what the panel says before', () => {
  const open = async () => {
    fireEvent.click(await screen.findByRole('button', { name: words.open }));
  };

  it('that customers keep the current tour, only when they see one', async () => {
    const published = await setup('published');
    const { unmount } = published.show();
    await open();
    expect(await screen.findByText(words.customersKeep)).toBeTruthy();
    unmount();
    const draft = await setup('draft');
    draft.show();
    await open();
    expect(await screen.findByText(words.replaceHint)).toBeTruthy();
    expect(screen.queryByText(words.customersKeep)).toBeNull();
  });

  it('that this browser cannot pick folders', async () => {
    Reflect.deleteProperty(HTMLInputElement.prototype, 'webkitdirectory');
    const { show } = await setup();
    show();
    expect(await screen.findByText(words.cannotPick)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.pick })).toBeNull();
  });

  it('that an archived house takes no tour', async () => {
    const { listing, show } = await setup();
    show({ ...listing, status: 'archived' });
    expect(await screen.findByText(words.archived)).toBeTruthy();
  });
});
