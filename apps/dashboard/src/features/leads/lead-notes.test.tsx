import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createQueryClient, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import type { StaffLead } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { leadUpdate } from './lead-board';
import { LeadDetail } from './lead-detail';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

const words = messages.en.dashboardLeads;
const THEIRS = 'THEIR NOTE';

const field = () => screen.getByLabelText<HTMLTextAreaElement>(words.notes);
const type = (value: string) => {
  fireEvent.change(field(), { target: { value } });
};
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const open = async () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const [lead] = (await api.staff.listLeads({}, { limit: 1 })).items;
  if (!lead) throw new Error('The samples have leads.');
  const queryClient = createQueryClient();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <StaffRoleProvider staff={undefined}>
          <LeadDetail id={lead.id} onChanged={vi.fn()} />
        </StaffRoleProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  await screen.findByLabelText(words.notes);
  return { api, id: lead.id, readAgain: () => act(() => queryClient.invalidateQueries()) };
};
/** Saves as a colleague, with the newest version. */
const colleague = async (api: SampleApi, id: string, change: Parameters<typeof leadUpdate>[1]) => {
  const lead: StaffLead = await api.staff.getLead(id);
  await api.staff.updateLead(id, leadUpdate(lead, change));
};
const storedNotes = async (api: SampleApi, id: string) => (await api.staff.getLead(id)).notes;

describe('the notes of a lead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('never erase a colleague’s note, however often Save is pressed', async () => {
    const { api, id } = await open();
    type('my note');
    await colleague(api, id, { notes: THEIRS });
    press(words.saveNotes);
    await screen.findByText(words.notesConflictTitle);
    expect(field().value).toBe('my note');
    const send = vi.spyOn(api.staff, 'updateLead');
    press(words.saveNotes);
    await waitFor(() => {
      expect(send).toHaveBeenCalledOnce();
    });
    await expect(send.mock.results[0]?.value).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(await storedNotes(api, id)).toBe(THEIRS);
    // The note on the page says what to do; "try again" would be wrong advice.
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('start over from theirs on Reload', async () => {
    const { api, id } = await open();
    type('my note');
    await colleague(api, id, { notes: THEIRS });
    press(words.saveNotes);
    await screen.findByText(words.notesConflictTitle);
    press(words.reload);
    expect(field().value).toBe(THEIRS);
    expect(screen.queryByText(words.notesConflictTitle)).toBeNull();
    type(`${THEIRS} and mine`);
    press(words.saveNotes);
    await waitFor(async () => {
      expect(await storedNotes(api, id)).toBe(`${THEIRS} and mine`);
    });
  });

  it('say so when a colleague’s note arrives before any save', async () => {
    const { api, id, readAgain } = await open();
    type('my note');
    await colleague(api, id, { notes: THEIRS });
    await readAgain();
    await screen.findByText(words.notesConflictTitle);
    expect(field().value).toBe('my note');
  });

  it('take a colleague’s note at once while nothing is typed', async () => {
    const { api, id, readAgain } = await open();
    await colleague(api, id, { notes: THEIRS });
    await readAgain();
    await waitFor(() => {
      expect(field().value).toBe(THEIRS);
    });
    expect(screen.queryByText(words.notesConflictTitle)).toBeNull();
  });

  it('are saved on the second try when only the status had changed', async () => {
    const { api, id } = await open();
    type('my note');
    await colleague(api, id, { status: 'negotiating' });
    press(words.saveNotes);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(words.conflict);
    });
    expect(screen.queryByText(words.notesConflictTitle)).toBeNull();
    expect(field().value).toBe('my note');
    press(words.saveNotes);
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(words.saved);
    });
    expect(await api.staff.getLead(id)).toMatchObject({ notes: 'my note', status: 'negotiating' });
    expect(screen.queryByText(words.notesConflictTitle)).toBeNull();
  });
});
