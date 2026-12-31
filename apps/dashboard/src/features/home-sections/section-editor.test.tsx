import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { HomeSectionsBoard } from './home-sections-board';
import { ManualHouses } from './manual-houses';
import { type HouseProblem, writableSection } from './section-draft';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  },
);

const words = messages.en.dashboardHomeSections;
const now = () => SAMPLE_EPOCH;

const show = (api: SampleApi, content = <HomeSectionsBoard />) =>
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api}>
        <StaffRoleProvider staff={undefined}>{content}</StaffRoleProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );

const sectionNamed = async (api: SampleApi, title: string) => {
  const section = (await api.staff.listHomeSections()).find((item) => item.title.en === title);
  if (!section) throw new Error(`No sample section ${title}.`);
  return section;
};
const openSection = async (title: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Edit ${title}` }));
};
const titleField = () => screen.getByLabelText<HTMLInputElement>('Title in English');
const press = (name: string) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
};

describe('editing a section someone else changed first', () => {
  const conflicting = async () => {
    const api = createSampleApi({ now });
    show(api);
    await openSection('Latest');
    const section = await sectionNamed(api, 'Latest');
    const theirs = { ...writableSection(section), title: { ...section.title, en: 'Theirs' } };
    await api.staff.saveHomeSection(section.id, { version: section.version, section: theirs });
    fireEvent.change(titleField(), { target: { value: 'Mine' } });
    press(words.save);
    await screen.findByText('Someone else changed this section first');
    return api;
  };

  it('keeps the sheet and what was typed, and starts over from theirs on Reload', async () => {
    const api = await conflicting();
    expect(titleField().value).toBe('Mine');
    press('Reload');
    await waitFor(() => {
      expect(titleField().value).toBe('Theirs');
    });
    expect(screen.queryByText('Someone else changed this section first')).toBeNull();
    fireEvent.change(titleField(), { target: { value: 'Mine' } });
    press(words.save);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await sectionNamed(api, 'Mine');
  });

  it('does not send while it reloads', async () => {
    const api = await conflicting();
    api.controls.setLatency(60);
    const send = vi.spyOn(api.staff, 'saveHomeSection');
    // Found before it is busy: then its name also says that it is loading.
    const save = screen.getByRole('button', { name: words.save });
    press('Reload');
    fireEvent.click(save);
    await waitFor(() => {
      expect(titleField().value).toBe('Theirs');
    });
    expect(send).not.toHaveBeenCalled();
    expect(screen.queryByText('Someone else changed this section first')).toBeNull();
  });

  it('keeps what was typed when the reload fails', async () => {
    const api = await conflicting();
    api.controls.setFailure('FORBIDDEN');
    press('Reload');
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(words.failed);
    });
    expect(titleField().value).toBe('Mine');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  });
});

it('switches every field of the editor off while a save runs', async () => {
  const api = createSampleApi({ now });
  show(api);
  await openSection('Houses with a garden');
  api.controls.setLatency(60);
  press(words.save);
  const fields = [
    screen.getByRole('combobox', { name: words.type }),
    screen.getByRole('checkbox', { name: words.hasTour }),
    screen.getByLabelText(words.priceMax),
    titleField(),
  ];
  await waitFor(() => {
    expect(fields.every((field) => field.matches(':disabled'))).toBe(true);
  });
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('adding a house by its code', () => {
  const field = () => screen.getByLabelText(words.houseCode);
  const type = (value: string) => {
    fireEvent.change(field(), { target: { value } });
  };
  const enter = () => {
    fireEvent.keyDown(field(), { key: 'Enter' });
  };
  const showPicker = (api: SampleApi) => {
    const onAdd = vi.fn((): HouseProblem | undefined => undefined);
    show(api, <ManualHouses itemIds={[]} onChange={vi.fn()} onAdd={onAdd} />);
    return onAdd;
  };

  it('ignores Enter while the house is looked up, then adds it', async () => {
    const api = createSampleApi({ now, latencyMs: 40 });
    const onAdd = showPicker(api);
    type('UPL-0002');
    enter();
    expect(screen.queryByText(words.notFound)).toBeNull();
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: words.addHouse }).getAttribute('aria-disabled'),
      ).toBeNull();
    });
    expect(onAdd).not.toHaveBeenCalled();
    enter();
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it('takes "already in" away once a house is added', async () => {
    const api = createSampleApi({ now });
    const onAdd = showPicker(api);
    onAdd.mockReturnValueOnce('alreadyIn');
    type('UPL-0002');
    const add = await screen.findByRole('button', { name: words.addHouse });
    await waitFor(() => {
      expect(add.getAttribute('aria-disabled')).toBeNull();
    });
    fireEvent.click(add);
    expect(screen.getByText(words.alreadyIn)).toBeTruthy();
    // Taken out of the section meanwhile, so the same code can be added now.
    fireEvent.click(add);
    expect(screen.queryByText(words.alreadyIn)).toBeNull();
  });

  it('asks for nothing until a code is typed, then for that house only', async () => {
    const api = createSampleApi({ now });
    const list = vi.spyOn(api.staff, 'listListings');
    showPicker(api);
    expect(list).not.toHaveBeenCalled();
    type('UPL-0002');
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });
    expect(list.mock.calls[0]?.[0]).toEqual({ code: 'UPL-0002' });
  });

  it('says that a lookup failed, and tries again', async () => {
    const api = createSampleApi({ now });
    const onAdd = showPicker(api);
    vi.spyOn(api.staff, 'listListings').mockRejectedValueOnce(
      new UplinkApiError('FORBIDDEN', 'No'),
    );
    type('UPL-0002');
    await screen.findByText(words.failed);
    expect(screen.queryByText(words.notFound)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: messages.en.actions.retry }));
    await waitFor(() => {
      expect(screen.queryByText(words.failed)).toBeNull();
    });
    fireEvent.click(await screen.findByRole('button', { name: words.addHouse }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});
