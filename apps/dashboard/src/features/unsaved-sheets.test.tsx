import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { messages } from '@uplink/i18n/messages';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type SampleSection, SampleSectionsProvider } from '@/lib/sample-sections';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { AreasBoard } from './areas/areas-board';
import { HomeSectionsBoard } from './home-sections/home-sections-board';
import { LeadsBoard } from './leads/leads-board';
import { SubmissionsBoard } from './submissions/submissions-board';
import { TeamBoard } from './team/team-board';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

const ask = vi.fn(() => false);
beforeEach(() => {
  vi.stubGlobal('confirm', ask);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  ask.mockClear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

const { dashboardSubmissions: submissionWords, dashboardLeads: leadWords } = messages.en;

const show = (board: ReactNode, samples: readonly SampleSection[] = []) => {
  const api = createSampleApi();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api}>
        <SampleSectionsProvider sections={samples}>
          <StaffRoleProvider staff={undefined}>{board}</StaffRoleProvider>
        </SampleSectionsProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  return api;
};
const open = async (name: string | RegExp) => {
  const [button] = await screen.findAllByRole('button', { name });
  if (!button) throw new Error('No button to open the sheet.');
  fireEvent.click(button);
  return within(await screen.findByRole('dialog'));
};
type Sheet = Awaited<ReturnType<typeof open>>;
const type = (field: HTMLElement, value: string) => {
  fireEvent.change(field, { target: { value } });
};

const SUB = /^Open .*SUB-0001/;
const leadNotes = async (sheet: Sheet) => sheet.findByLabelText<HTMLInputElement>(leadWords.notes);
const rejectReason = async (sheet: Sheet) => {
  fireEvent.click(await sheet.findByRole('button', { name: submissionWords.toRejected }));
  return sheet.findByLabelText<HTMLInputElement>(submissionWords.rejectReason);
};
const sectionTitle = async (sheet: Sheet) =>
  sheet.findByLabelText<HTMLInputElement>('Title in English');

describe.each([
  ['a home section', <HomeSectionsBoard key="s" />, /^Edit /, sectionTitle],
  ['the notes of a lead', <LeadsBoard key="l" />, /^Open the lead for/, leadNotes],
  ['the reason of a rejection', <SubmissionsBoard key="r" />, SUB, rejectReason],
] as const)('typing %s', (_, board, opener, fieldOf) => {
  it('is asked about before the sheet closes, until it is back as it was', async () => {
    show(board);
    const sheet = await open(opener);
    const field = await fieldOf(sheet);
    const before = field.value;
    type(field, 'Not saved yet');
    fireEvent.click(sheet.getByRole('button', { name: 'Close' }));
    expect(ask).toHaveBeenCalledOnce();
    expect(field.value).toBe('Not saved yet');
    type(field, before);
    fireEvent.click(sheet.getByRole('button', { name: 'Close' }));
    expect(ask).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

const areaName = async (sheet: Sheet) => sheet.findByLabelText<HTMLInputElement>('Name in English');
const inviteName = async (sheet: Sheet) => {
  type(sheet.getByLabelText('Email'), 'new.member@example.com');
  return sheet.findByLabelText<HTMLInputElement>('Name');
};

describe.each([
  ['a home section', <HomeSectionsBoard key="s" />, /^Edit /, sectionTitle],
  ['an area', <AreasBoard key="a" />, 'Edit Slemani', areaName],
  ['the notes of a lead', <LeadsBoard key="l" />, /^Open the lead for/, leadNotes],
  ['a rejection', <SubmissionsBoard key="r" />, SUB, rejectReason],
  ['an invite', <TeamBoard key="t" />, 'Invite someone', inviteName],
] as const)('closing while the save of %s runs', (_, board, opener, fieldOf) => {
  it('does nothing until it has ended, and asks again after a failure', async () => {
    const api = show(board);
    const sheet = await open(opener);
    const field = await fieldOf(sheet);
    type(field, 'Mine');
    const close = sheet.getByRole('button', { name: 'Close' });
    api.controls.setFailure('FORBIDDEN');
    api.controls.setLatency(60);
    if (!field.form) throw new Error('The field sits in a form.');
    fireEvent.submit(field.form);
    await waitFor(() => {
      expect(field.form?.querySelector('[aria-disabled="true"]')).not.toBeNull();
    });
    expect(close.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(close);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(ask).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
    await waitFor(() => {
      expect(field.form?.querySelector('[aria-disabled="true"]')).toBeNull();
    });
    expect(field.value).toBe('Mine');
    expect(close.getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(close);
    expect(ask).toHaveBeenCalledOnce();
  });
});

describe('a save that worked while the list behind it hangs', () => {
  it('closes the sheet, says so, and shows the change', async () => {
    const api = show(<HomeSectionsBoard />);
    const sheet = await open('Edit Latest');
    const field = await sectionTitle(sheet);
    type(field, 'Newest first');
    vi.spyOn(api.staff, 'listHomeSections').mockReturnValue(new Promise(() => undefined));
    if (!field.form) throw new Error('The field sits in a form.');
    fireEvent.submit(field.form);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(toast.success).toHaveBeenCalledWith(messages.en.dashboardHomeSections.saved);
    expect(screen.getByRole('button', { name: 'Edit Newest first' })).toBeTruthy();
  });

  it('unlocks an open lead, and the next change makes no conflict', async () => {
    const api = show(<LeadsBoard />);
    const sheet = await open(/^Open the lead for/);
    const field = await leadNotes(sheet);
    const hang = () => new Promise<never>(() => undefined);
    vi.spyOn(api.staff, 'listLeads').mockImplementation(hang);
    vi.spyOn(api.staff, 'getLead').mockImplementation(hang);
    for (const [index, note] of ['First', 'Second'].entries()) {
      type(field, note);
      fireEvent.click(sheet.getByRole('button', { name: leadWords.saveNotes }));
      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledTimes(index + 1);
      });
    }
    expect(toast.error).not.toHaveBeenCalled();
    fireEvent.click(sheet.getByRole('button', { name: 'Close' }));
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('"It became a house"', () => {
  it.each([
    [['submissions'], true],
    [[], false],
  ] as const)('with samples beside the API in %j is off: %s', async (samples, isOff) => {
    show(<SubmissionsBoard />, samples);
    const sheet = await open(/^Open .*SUB-0004/);
    const step = await sheet.findByRole<HTMLButtonElement>('button', {
      name: submissionWords.toConverted,
    });
    expect(step.disabled).toBe(isOff);
  });
});

describe('saving an area with Enter', () => {
  it('gives the keyboard back to the field when the save is refused', async () => {
    const api = show(<AreasBoard />);
    const sheet = await open('Edit Slemani');
    const name = sheet.getByLabelText<HTMLInputElement>('Name in English');
    name.focus();
    type(name, 'Mine');
    api.controls.setFailure('FORBIDDEN');
    api.controls.setLatency(40);
    if (!name.form) throw new Error('The name sits in a form.');
    fireEvent.submit(name.form);
    await waitFor(() => {
      expect(name.disabled).toBe(true);
    });
    // Browsers drop the focus of a field that is switched off; jsdom keeps it.
    name.blur();
    await waitFor(() => {
      expect(name.disabled).toBe(false);
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(name);
    });
  });
});
