import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  createIdempotencyKey,
  createQueryClient,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { StaffRole } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { saveFile } from '@/lib/save-file';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { memberAs } from '../../testing';
import { writeOf } from '../form/listing-write';
import { HouseTab } from '../house-tab';
import { EditorStatus } from '../status-bar';

type UiModule = typeof Ui;

vi.mock('@/lib/save-file', () => ({ saveFile: vi.fn() }));
vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/houses/UPL-0001/photos',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);
beforeEach(() => {
  vi.mocked(saveFile).mockClear();
});

const words = messages.en.dashboardUploads;
/** Longer than the pause between two looks at the files. */
const CHECKED = { timeout: 8000 };

const show = (
  api: SampleApi,
  role: StaffRole = 'owner',
  code = 'UPL-0001',
  client = createQueryClient(),
) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <StaffRoleProvider staff={memberAs(role)}>
        <UplinkApiProvider api={api} queryClient={client}>
          <EditorStatus code={code} />
          <HouseTab code={code} tab="photos" />
        </UplinkApiProvider>
      </StaffRoleProvider>
    </TranslatorProvider>,
  );

/** The clock runs, so the newer of two files is known by its time. */
const apiAs = (actAs: StaffRole = 'owner') =>
  createSampleApi({ now: () => new Date(SAMPLE_EPOCH.getTime() + performance.now()), actAs });

const houseOf = async (api: SampleApi, code = 'UPL-0001') => {
  const [house] = (await api.staff.listListings({ code }, {})).items;
  if (!house) throw new Error(`No sample house ${code}.`);
  return house;
};

/** A photographer who has this house, until `take`. */
const photographerAt = async (code: string) => {
  const api = apiAs();
  const { id, version } = await houseOf(api, code);
  const member = (await api.staff.listTeam()).find(({ role }) => role === 'photographer');
  if (!member) throw new Error('No sample photographer');
  const given = await api.staff.assignPhotographer(id, { version, photographerId: member.id });
  const take = () =>
    api.staff.assignPhotographer(id, { version: given.version, photographerId: null });
  return { id, take, theirs: api.actingAs('photographer') };
};

const jpeg = (name: string) =>
  new File([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], name, { type: 'image/jpeg' });
const pdf = (name: string) => new File(['%PDF-1.4 signed'], name, { type: 'application/pdf' });

const pick = async (kind: 'photo' | 'document', ...files: File[]) => {
  const input = await waitFor(() => {
    const found = document.querySelector<HTMLInputElement>(`input[data-kind="${kind}"]`);
    if (found === null) throw new Error(`No ${kind} input`);
    return found;
  });
  fireEvent.change(input, { target: { files } });
};

/** What a screen reader is told of the files on their way. */
const announced = () => screen.getAllByRole('status').map(({ textContent }) => textContent);
const confirmRemoval = async () => {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: words.rows.removeConfirm }));
};

const photosShown = () => screen.getAllByRole('img', { name: /^Photo \d+ of/ }).length;
const openMenu = async (name: string) => {
  fireEvent.keyDown(await screen.findByRole('button', { name }), { key: 'Enter' });
};

describe('sending photos', () => {
  it('sends a photo, shows it being checked, then among the photos', async () => {
    const api = apiAs();
    const { photos } = await houseOf(api);
    show(api);
    await pick('photo', jpeg('front.jpg'));
    const row = await screen.findByText(words.rows.processing);
    expect(within(row.closest('li') ?? row).getByText('front.jpg')).toBeTruthy();
    await waitFor(() => {
      expect(photosShown()).toBe(photos.length + 1);
    }, CHECKED);
    expect(screen.queryByText('front.jpg')).toBeNull();
  }, 15_000);

  it('sends the next files while the list of the first ones hangs', async () => {
    const api = apiAs();
    const { id } = await houseOf(api);
    show(api);
    await screen.findByRole('button', { name: words.photos.pick });
    const files = api.staff.listListingMedia;
    vi.spyOn(api.staff, 'listListingMedia').mockReturnValue(new Promise(() => undefined));
    await pick('photo', ...['a', 'b', 'c', 'd'].map((name) => jpeg(`${name}.jpg`)));
    await waitFor(() => {
      expect(screen.getAllByText(words.rows.processing)).toHaveLength(4);
    });
    expect(announced()).toContain(words.rows.allSent);
    const stored = (await files(id)).filter(({ status }) => status !== 'ready');
    expect(stored).toHaveLength(4);
  });

  it('names each refused file and sends the good one', async () => {
    const api = apiAs();
    const start = vi.spyOn(api.staff, 'startMediaUpload');
    show(api);
    const good = jpeg('good.jpg');
    await pick('photo', good, new File(['heic'], 'phone.heic'), new File([], 'empty.jpg'), good);
    const alert = await screen.findByRole('alert');
    const refused = within(alert)
      .getAllByRole('listitem')
      .map(({ textContent }) => textContent);
    expect(refused).toEqual([
      `phone.heic${words.problems.type_not_allowed}`,
      `empty.jpg${words.problems.empty}`,
      `good.jpg${words.problems.duplicate}`,
    ]);
    await screen.findByText(words.rows.processing);
    expect(start).toHaveBeenCalledTimes(1);
    fireEvent.click(within(alert).getByRole('button', { name: words.dismiss }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement?.textContent).toBe(words.photos.heading);
  });

  it('keeps a failed file and tries it again', async () => {
    const api = apiAs();
    const send = vi
      .spyOn(api.staff, 'sendUploadPart')
      .mockRejectedValueOnce(new UplinkApiError('INTERNAL', 'no'));
    show(api);
    await pick('photo', jpeg('front.jpg'));
    await screen.findByText(words.problems.failed);
    expect(announced()).toContain('Files that were not added: 1');
    fireEvent.click(screen.getByRole('button', { name: /^Try .*front\.jpg/ }));
    expect(document.activeElement?.textContent).toContain('front.jpg');
    await screen.findByText(words.rows.processing);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('cancels a photo on its way and leaves nothing of it on the house', async () => {
    const api = apiAs();
    const { id } = await houseOf(api);
    vi.spyOn(api.staff, 'sendUploadPart').mockImplementation(
      (_url, _part, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => {
            reject(new DOMException('cancelled', 'AbortError'));
          });
        }),
    );
    show(api);
    await pick('photo', jpeg('front.jpg'));
    await screen.findByRole('progressbar');
    fireEvent.click(screen.getByRole('button', { name: /^Cancel .*front\.jpg/ }));
    await waitFor(async () => {
      const files = await api.staff.listListingMedia(id);
      expect(files.filter(({ status }) => status !== 'ready')).toEqual([]);
    });
    expect(screen.queryByText('front.jpg')).toBeNull();
    expect(document.activeElement?.textContent).toBe(words.photos.heading);
  });

  it('asks before it removes an unfinished file, and keeps the place', async () => {
    const api = apiAs();
    const { id } = await houseOf(api);
    await api.staff.startMediaUpload(id, { kind: 'photo', contentType: 'image/jpeg', bytes: 8 });
    show(api);
    const remove = await screen.findByRole('button', { name: /^Remove .*Photo/ });
    fireEvent.click(remove);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: messages.en.actions.cancel }));
    await waitFor(() => {
      expect(document.activeElement).toBe(remove);
    });
    expect(screen.getByText(words.rows.unfinished)).toBeTruthy();
    fireEvent.click(remove);
    await confirmRemoval();
    await waitFor(() => {
      expect(screen.queryByText(words.rows.unfinished)).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(words.photos.heading);
    });
  });

  it('keeps the question open when the file fails meanwhile', async () => {
    const api = apiAs();
    const { id } = await houseOf(api);
    const { media } = await api.staff.startMediaUpload(id, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: 8,
    });
    const client = createQueryClient();
    show(api, 'owner', 'UPL-0001', client);
    fireEvent.click(await screen.findByRole('button', { name: /^Remove .*Photo/ }));
    await screen.findByRole('dialog');
    const failed = { ...media, status: 'failed', failure: 'image_unreadable' } as const;
    vi.spyOn(api.staff, 'listListingMedia').mockResolvedValue([failed]);
    await client.invalidateQueries();
    await screen.findByText(words.failures.image_unreadable);
    expect(screen.getByRole('dialog').textContent).toContain(words.rows.removeUnfinished);
  });

  it('keeps the question open when the photo joins the house meanwhile', async () => {
    const api = apiAs();
    const { id } = await houseOf(api);
    const { media } = await api.staff.startMediaUpload(id, {
      kind: 'photo',
      contentType: 'image/jpeg',
      bytes: 8,
    });
    const client = createQueryClient();
    show(api, 'owner', 'UPL-0001', client);
    fireEvent.click(await screen.findByRole('button', { name: /^Remove .*Photo/ }));
    const dialog = await screen.findByRole('dialog');
    const ready = { ...media, status: 'ready' } as const;
    vi.spyOn(api.staff, 'listListingMedia').mockResolvedValue([ready]);
    await client.invalidateQueries();
    await waitFor(() => {
      expect(screen.queryByText(words.rows.unfinished)).toBeNull();
    });
    expect(screen.getByRole('dialog')).toBe(dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: messages.en.actions.cancel }));
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(words.photos.heading);
    });
  });

  it('keeps the error and its button while it looks again', async () => {
    const api = apiAs();
    const list = vi
      .spyOn(api.staff, 'listListingMedia')
      .mockRejectedValueOnce(new UplinkApiError('NETWORK', 'offline'))
      .mockReturnValue(new Promise(() => undefined));
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    show(api, 'owner', 'UPL-0001', client);
    const again = await screen.findByRole('button', { name: messages.en.actions.retry });
    again.focus();
    fireEvent.click(again);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
    // Longer than the moment the page needs to draw the new state.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.activeElement).toBe(again);
  });

  it.each([true, false])(
    'removes a failed file at once, focus still there: %s',
    async (isStill) => {
      const api = apiAs();
      const { id } = await houseOf(api);
      const { media } = await api.staff.startMediaUpload(id, {
        kind: 'photo',
        contentType: 'image/jpeg',
        bytes: 8,
      });
      const failed = { ...media, status: 'failed', failure: 'image_unreadable' } as const;
      const list = api.staff.listListingMedia;
      vi.spyOn(api.staff, 'listListingMedia').mockImplementation(async (...asked) =>
        (await list(...asked)).map((file) => (file.id === media.id ? failed : file)),
      );
      show(api);
      const remove = await screen.findByRole('button', { name: /^Remove .*Photo/ });
      expect(announced()).toContain('Files that were not added: 1');
      const elsewhere = screen.getByRole('button', { name: words.photos.pick });
      remove.focus();
      fireEvent.click(remove);
      if (!isStill) elsewhere.focus();
      await waitFor(() => {
        expect(screen.queryByText(words.failures.image_unreadable)).toBeNull();
      });
      await waitFor(() => {
        expect(document.activeElement?.textContent).toBe(
          isStill ? words.photos.heading : elsewhere.textContent,
        );
      });
    },
  );

  it('says beside the missing photos that some are being checked', async () => {
    const api = apiAs();
    const { id, code, version } = await api.staff.createListing(
      { ...writeOf(await houseOf(api)), featured: null },
      {
        idempotencyKey: createIdempotencyKey(),
      },
    );
    await api.staff.changeListingStatus(id, { version, status: 'in_review' });
    show(api, 'owner', code);
    await pick('photo', jpeg('a.jpg'));
    expect(await screen.findByText(/^Photos still being checked: 1/)).toBeTruthy();
  });

  it('takes no files for an archived house, nor from a viewer', async () => {
    const api = apiAs();
    const { id, version } = await houseOf(api);
    await api.staff.changeListingStatus(id, { version, status: 'archived' });
    const { unmount } = show(api);
    const button = await screen.findByRole('button', { name: words.photos.pick });
    expect(button.hasAttribute('disabled')).toBe(true);
    unmount();
    const viewer = apiAs('viewer');
    const list = vi.spyOn(viewer.staff, 'listListingMedia');
    show(viewer, 'viewer');
    await screen.findByRole('heading', { name: messages.en.dashboardHouses.photos.heading });
    expect(screen.queryByRole('button', { name: words.photos.pick })).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });
});

describe('the photos of a house', () => {
  it('makes a photo the cover, and keeps that order when another photo goes', async () => {
    const api = apiAs();
    const { id, photos } = await houseOf(api);
    show(api);
    await openMenu('Options for photo 3');
    fireEvent.click(await screen.findByRole('menuitem', { name: words.card.makeCover }));
    await openMenu('Options for photo 2');
    fireEvent.click(await screen.findByRole('menuitem', { name: words.card.remove }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: words.card.remove }));
    await waitFor(() => {
      expect(photosShown()).toBe(photos.length - 1);
    });
    // The keyboard goes on from the photo that took its place.
    await waitFor(() => {
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Options for photo 2');
    });
    expect(toast.success).toHaveBeenCalledWith(words.card.removed);
    fireEvent.click(
      screen.getByRole('button', { name: messages.en.dashboardHouses.photos.saveOrder }),
    );
    const left = photos.filter((_, index) => index !== 0);
    const expected = [photos[2], ...left.filter((photo) => photo !== photos[2])];
    await waitFor(async () => {
      expect((await api.staff.getListing(id)).photos.map((photo) => photo.id)).toEqual(
        expected.map((photo) => photo?.id),
      );
    });
  });

  it('says why a photo of a house on the market cannot go', async () => {
    const api = apiAs();
    vi.spyOn(api.staff, 'removeMedia').mockRejectedValue(
      new UplinkApiError('VALIDATION_FAILED', 'no', {
        details: { rule: 'photos_below_minimum' },
      }),
    );
    show(api);
    await openMenu('Options for photo 1');
    fireEvent.click(await screen.findByRole('menuitem', { name: words.card.remove }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: words.card.remove }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('at least 5 photos');
  });
});

describe('the owner agreement', () => {
  it('is sent, replaces the old one, and is saved as a file without its address', async () => {
    const api = apiAs();
    const { id, ownerAgreementMediaId } = await houseOf(api);
    show(api);
    await pick('document', pdf('signed.pdf'));
    await waitFor(async () => {
      expect((await api.staff.getListing(id)).ownerAgreementMediaId).not.toBe(
        ownerAgreementMediaId,
      );
    }, CHECKED);
    expect(screen.queryByText(words.rows.replaced)).toBeNull();
    await pick('document', pdf('newer.pdf'));
    const replaced = await screen.findByText(words.rows.replaced, {}, CHECKED);
    fireEvent.click(
      within(replaced.closest('li') ?? replaced).getByRole('button', { name: /^Remove/ }),
    );
    expect(await screen.findByText(words.rows.removeReplaced)).toBeTruthy();
    await confirmRemoval();
    await waitFor(() => {
      expect(screen.queryByText(words.rows.replaced)).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: words.agreement.open }));
    await waitFor(() => {
      expect(saveFile).toHaveBeenCalledTimes(1);
    });
    const [file, name] = vi.mocked(saveFile).mock.calls[0] ?? [];
    expect(name).toBe('agreement-UPL-0001.pdf');
    expect(await file?.text()).toBe('%PDF-1.4 signed');
    expect(document.body.innerHTML).not.toContain('blob:');
  }, 20_000);

  it.each([
    {
      why: 'it came too late',
      error: new UplinkApiError('VALIDATION_FAILED', 'no', {
        details: { rule: 'agreement_in_use' },
      }),
      says: 'had arrived before',
    },
    {
      why: 'the connection is gone',
      error: new UplinkApiError('NETWORK', 'offline'),
      says: words.removeProblems.failed,
    },
  ])('says so when cancelling does not clear the file: $why', async ({ error, says }) => {
    vi.mocked(toast.error).mockClear();
    const api = apiAs();
    vi.spyOn(api.staff, 'removeMedia').mockRejectedValue(error);
    let finish: () => void = () => undefined;
    const complete = api.staff.completeUpload;
    vi.spyOn(api.staff, 'completeUpload').mockImplementation(async (id) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return complete(id);
    });
    show(api);
    await pick('document', pdf('wrong.pdf'));
    await screen.findByText('100% sent');
    fireEvent.click(screen.getByRole('button', { name: /^Cancel .*wrong\.pdf/ }));
    finish();
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(says));
    });
  });

  it('is not shown to a photographer, who still sends photos', async () => {
    const { theirs } = await photographerAt('UPL-0001');
    show(theirs, 'photographer');
    await pick('photo', jpeg('front.jpg'));
    expect(await screen.findByText(words.rows.processing, {}, CHECKED)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.agreement.heading })).toBeNull();
  }, 20_000);

  it('goes with the house when that is taken from the photographer', async () => {
    const { theirs, id, take } = await photographerAt('UPL-0001');
    await theirs.staff.startMediaUpload(id, { kind: 'photo', contentType: 'image/jpeg', bytes: 8 });
    const client = createQueryClient();
    show(theirs, 'photographer', 'UPL-0001', client);
    await screen.findByText(words.rows.unfinished);
    await take();
    // Only the files are read again, as they are by themselves while one is on its way.
    await client.refetchQueries({ queryKey: queryKeys.staff.listingMedia(id) });
    expect(await screen.findByText(messages.en.dashboardHouses.notFound.title)).toBeTruthy();
    expect(screen.queryByText(words.rows.unfinished)).toBeNull();
    expect(client.getQueryData(queryKeys.staff.listingMedia(id))).toBeUndefined();
  });

  it('goes with the house when a photo is refused, as the house was taken', async () => {
    const { theirs, take } = await photographerAt('UPL-0001');
    show(theirs, 'photographer');
    await screen.findByRole('button', { name: words.photos.pick });
    await take();
    await pick('photo', jpeg('front.jpg'));
    expect(await screen.findByText(messages.en.dashboardHouses.notFound.title)).toBeTruthy();
  });
});
