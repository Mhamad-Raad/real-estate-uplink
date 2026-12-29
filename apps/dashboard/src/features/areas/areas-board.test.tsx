import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { areaRuleCodes, type StaffArea } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import { AreasBoard } from './areas-board';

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
