import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { areaRuleCodes, type StaffArea } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { AreasBoard } from './areas-board';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

const TREE = { name: 'Governorates, cities and neighbourhoods' };
const now = () => SAMPLE_EPOCH;

const show = (api = createSampleApi({ now }), initialAreas?: readonly StaffArea[]) => {
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api}>
        <StaffRoleProvider staff={undefined}>
          <AreasBoard {...(initialAreas !== undefined && { initialAreas })} />
        </StaffRoleProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
};

const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => {
  fireEvent.click(await button(name));
};
/** Answers the open question, such as "Archive Sarchnar?". */
const answer = (name: string) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
};
const areaNamed = async (api: ReturnType<typeof createSampleApi>, name: string) => {
  const area = (await api.staff.listAreas({})).find((item) => item.name.en === name);
  if (!area) throw new Error(`No sample area ${name}.`);
  return area;
};
const refusal = (rule: string) =>
  new UplinkApiError('VALIDATION_FAILED', 'No', { details: { rule } });

describe('archiving areas', () => {
  it('archives an area after asking, marks it, and brings it back', async () => {
    const api = createSampleApi({ now });
    show(api);
    await press('Show the areas in Slemani');
    expect(screen.queryByText('Archived')).toBeNull();
    await press('Archive Sarchnar');
    expect((await areaNamed(api, 'Sarchnar')).archivedAt).toBeNull();
    answer('Archive');
    expect(await screen.findByText('Archived')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await areaNamed(api, 'Sarchnar')).archivedAt).not.toBeNull();

    await press('Bring back Sarchnar');
    answer('Bring back');
    await button('Archive Sarchnar');
    expect(screen.queryByText('Archived')).toBeNull();
    expect((await areaNamed(api, 'Sarchnar')).archivedAt).toBeNull();
  });

  it('says what stands in the way, and keeps the question open', async () => {
    show();
    await press('Archive Slemani');
    answer('Archive');
    expect((await screen.findByRole('alert')).textContent).toBe(
      messages.en.dashboardAreas.rules.has_active_children,
    );
    expect(screen.getByRole('dialog', { name: 'Archive Slemani?' })).toBeTruthy();
  });

  it('stays open while the change runs, so a refusal is always seen', async () => {
    const api = createSampleApi({ now });
    show(api);
    await button('Archive Slemani');
    api.controls.setLatency(50);
    await press('Archive Slemani');
    answer('Archive');
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(true);
    });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('offers no new areas inside an archived one', async () => {
    const api = createSampleApi({ now });
    const slemani = await areaNamed(api, 'Slemani');
    const archived = { ...slemani, archivedAt: SAMPLE_EPOCH.toISOString() };
    const areas = await api.staff.listAreas({});
    show(
      createSampleApi({ now, failure: 'FORBIDDEN' }),
      areas.map((area) => (area.id === slemani.id ? archived : area)),
    );
    await button('Bring back Slemani');
    expect(screen.queryByRole('button', { name: 'Add a neighbourhood in Slemani' })).toBeNull();
  });

  it('closes and reads the areas again when someone else changed the area first', async () => {
    const api = createSampleApi({ now });
    show(api);
    await press('Show the areas in Slemani');
    const { id, version } = await areaNamed(api, 'Sarchnar');
    await api.staff.setAreaArchived(id, { version, archived: true });
    await press('Archive Sarchnar');
    answer('Archive');
    await button('Bring back Sarchnar');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('editing an area someone else changed first', () => {
  const CONFLICT = 'Someone else changed this area first';
  const nameField = () => screen.getByLabelText<HTMLInputElement>('Name in English');

  const conflicting = async (beforeSave?: (staff: SampleApi['staff']) => void) => {
    const api = createSampleApi({ now });
    show(api);
    await press('Edit Slemani');
    const { id, version, kind, parentId, name, aliases, centroid, mapView } = await areaNamed(
      api,
      'Slemani',
    );
    const area = { kind, parentId, name: { ...name, en: 'Theirs' }, aliases, centroid, mapView };
    await api.staff.updateArea(id, { version, area });
    fireEvent.change(nameField(), { target: { value: 'Mine' } });
    beforeSave?.(api.staff);
    answer('Save the area');
    await screen.findByText(CONFLICT);
    return api;
  };

  it('keeps the sheet and what was typed, and starts over from theirs on Reload', async () => {
    const api = await conflicting();
    expect(nameField().value).toBe('Mine');
    const reload = screen.getByRole('button', { name: 'Reload' });
    reload.focus();
    fireEvent.click(reload);
    await waitFor(() => {
      expect(nameField().value).toBe('Theirs');
    });
    expect(screen.queryByText(CONFLICT)).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Name in کوردی'));
    fireEvent.change(nameField(), { target: { value: 'Mine' } });
    answer('Save the area');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await areaNamed(api, 'Mine');
  });

  it('never sends an old text with their version, when reopened during a Reload', async () => {
    // The list keeps the old name until the area is open again.
    const { promise: isReopened, resolve: letListArrive } = Promise.withResolvers<undefined>();
    const api = await conflicting((staff) => {
      const read = staff.listAreas.bind(staff);
      vi.spyOn(staff, 'listAreas').mockImplementation(async (...request) => {
        await isReopened;
        return read(...request);
      });
    });
    answer('Reload');
    vi.stubGlobal('confirm', () => true);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    answer('Close');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await press('Edit Slemani');
    expect(nameField().value).toBe('Slemani');
    letListArrive(undefined);
    // The tree has their name once the reload is done.
    await waitFor(() => {
      expect(screen.getAllByText(/Theirs/).length).toBeGreaterThan(0);
    });
    answer('Save the area');
    await screen.findByText(CONFLICT);
    await areaNamed(api, 'Theirs');
  });

  it('switches every field off while a save runs', async () => {
    const api = createSampleApi({ now });
    show(api);
    await press('Show the areas in Slemani');
    await press('Edit Sarchnar');
    api.controls.setLatency(60);
    answer('Save the area');
    const parent = screen.getByRole('combobox', { name: 'Inside' });
    await waitFor(() => {
      expect(parent.matches(':disabled')).toBe(true);
    });
    expect(nameField().disabled).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('keeps what was typed when the reload fails', async () => {
    const api = await conflicting();
    api.controls.setFailure('FORBIDDEN');
    answer('Reload');
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(messages.en.dashboardAreas.failed);
    });
    expect(nameField().value).toBe('Mine');
    expect(screen.getByText(CONFLICT)).toBeTruthy();
  });
});

describe('closing the area editor', () => {
  const editSlemani = async (typed: string) => {
    const ask = vi.fn(() => false);
    vi.stubGlobal('confirm', ask);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    show();
    await press('Edit Slemani');
    const name = screen.getByLabelText<HTMLInputElement>('Name in English');
    fireEvent.change(name, { target: { value: typed } });
    return { ask, name };
  };

  it('asks when something was typed, and keeps it when the answer is no', async () => {
    const { ask, name } = await editSlemani('Mine');
    answer('Close');
    expect(ask).toHaveBeenCalledOnce();
    expect(name.value).toBe('Mine');
  });

  it('asks nothing once the typed text is back to what is saved', async () => {
    const { ask, name } = await editSlemani('Mine');
    fireEvent.change(name, { target: { value: 'Slemani' } });
    answer('Close');
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks nothing after a save', async () => {
    const { ask } = await editSlemani('Mine');
    answer('Save the area');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('a refused area write', () => {
  it.each(areaRuleCodes)('says why in words for %s', async (rule) => {
    const api = createSampleApi({ now });
    vi.spyOn(api.staff, 'setAreaArchived').mockRejectedValue(refusal(rule));
    vi.spyOn(api.staff, 'updateArea').mockRejectedValue(refusal(rule));
    show(api);
    const words = messages.en.dashboardAreas.rules[rule];
    await press('Archive Slemani');
    answer('Archive');
    expect((await screen.findByRole('alert')).textContent).toBe(words);
    answer('Cancel');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await press('Edit Slemani');
    answer('Save the area');
    expect((await screen.findByRole('alert')).textContent).toBe(words);
  });
});

describe('AreasBoard', () => {
  it('shows what the server loaded in the first render, with no loading state', async () => {
    const areas = await createSampleApi({ now }).staff.listAreas({});
    // The browser's API fails, so a request of its own would show.
    show(createSampleApi({ now, failure: 'FORBIDDEN' }), areas);
    expect(screen.getByRole('region', TREE)).toBeTruthy();
    expect(screen.queryByText('Loading')).toBeNull();
  });

  it('shows loading, then an error with a retry that works', async () => {
    // A final error, so the hook does not retry on its own first.
    const api = createSampleApi({ now, latencyMs: 20, failure: 'FORBIDDEN' });
    show(api);
    expect(screen.getByText('Loading')).toBeTruthy();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    api.controls.setFailure(null);
    fireEvent.click(retry);
    expect(await screen.findByRole('region', TREE)).toBeTruthy();
  });
});
