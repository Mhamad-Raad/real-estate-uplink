import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createQueryClient,
  queryKeys,
  UplinkApiError,
  UplinkApiProvider,
} from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { settingsRuleCodes, type UpdateSettingsRequest } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { StaffRoleProvider } from '@/lib/staff-role';
import { TranslatorProvider } from '@/lib/translator-provider';
import type * as Ui from '@/ui';
import { toast } from '@/ui';
import { CompanySettings } from './company-settings';

type UiModule = typeof Ui;

vi.mock('@/ui', async (original) => ({
  ...(await original<UiModule>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

const CONFLICT = 'Someone else saved the settings first';
const RATE = 'Dinars for one US dollar';

const show = async () => {
  const api = createSampleApi({ now: () => SAMPLE_EPOCH });
  const queryClient = createQueryClient();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api} queryClient={queryClient}>
        <StaffRoleProvider staff={undefined}>
          <CompanySettings />
        </StaffRoleProvider>
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  await screen.findByLabelText(RATE);
  /** What a window focus does after a minute: read the settings again. */
  const refetch = async () => {
    await queryClient.refetchQueries({ queryKey: queryKeys.staff.settings() });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  return { api, refetch };
};

const saveElsewhere = async (api: SampleApi, change: Partial<UpdateSettingsRequest>) => {
  const { version, contact, minSupportedVersion, usdToIqd, featureFlags, cityIds } =
    await api.staff.getSettings();
  const current = { version, contact, minSupportedVersion, usdToIqd, featureFlags, cityIds };
  return api.staff.updateSettings({ ...current, ...change });
};

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string, value: string) => {
  fireEvent.change(field(label), { target: { value } });
};
const save = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Save the settings' }));
};

/** Whether closing the tab now would make the browser ask first. */
const asksOnClose = () => {
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  return unload.defaultPrevented;
};

describe('CompanySettings', () => {
  it('asks before leaving with typed changes, and not once they are saved', async () => {
    await show();
    expect(asksOnClose()).toBe(false);
    type(RATE, '1700');
    expect(asksOnClose()).toBe(true);
    save();
    await waitFor(() => {
      expect(asksOnClose()).toBe(false);
    });
    expect(field(RATE).value).toBe('1700');
  });

  it('keeps what was typed when someone else saves, and says so', async () => {
    const { api, refetch } = await show();
    type('Email', 'typed.sample@example.com');
    await saveElsewhere(api, { usdToIqd: 1600 });
    await refetch();
    expect(screen.getByText(CONFLICT)).toBeTruthy();
    expect(field('Email').value).toBe('typed.sample@example.com');

    // Saving now would write over their rate, so it is refused and nothing is lost.
    save();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect((await api.staff.getSettings()).usdToIqd).toBe(1600);
    expect(field('Email').value).toBe('typed.sample@example.com');

    const reload = screen.getByRole('button', { name: 'Reload' });
    reload.focus();
    fireEvent.click(reload);
    await waitFor(() => {
      expect(field(RATE).value).toBe('1600');
    });
    expect(screen.queryByText(CONFLICT)).toBeNull();
    // The Reload button is gone; the keyboard goes on from the first field.
    expect(document.activeElement).toBe(field('Phone number'));
    type('Email', 'typed.sample@example.com');
    save();
    await waitFor(async () => {
      expect((await api.staff.getSettings()).contact.email).toBe('typed.sample@example.com');
    });
    expect((await api.staff.getSettings()).usdToIqd).toBe(1600);
  });

  it('shows the conflict when the save itself finds a newer version', async () => {
    const { api } = await show();
    type(RATE, '1700');
    await saveElsewhere(api, { usdToIqd: 1600 });
    save();
    expect(await screen.findByText(CONFLICT)).toBeTruthy();
    expect(field(RATE).value).toBe('1700');
    expect((await api.staff.getSettings()).usdToIqd).toBe(1600);
  });

  it('keeps the conflict and what was typed when the reload fails', async () => {
    const { api } = await show();
    type(RATE, '1700');
    await saveElsewhere(api, { usdToIqd: 1600 });
    save();
    await screen.findByText(CONFLICT);
    api.controls.setFailure('FORBIDDEN');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText(CONFLICT)).toBeTruthy();
    expect(field(RATE).value).toBe('1700');
  });

  it.each(settingsRuleCodes)('says why in words when a save breaks %s', async (rule) => {
    const { api } = await show();
    vi.spyOn(api.staff, 'updateSettings').mockRejectedValue(
      new UplinkApiError('VALIDATION_FAILED', 'No', { details: { rule } }),
    );
    save();
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(messages.en.dashboardSettings.rules[rule]);
    });
  });

  it('takes their version quietly when nothing was typed', async () => {
    const { api, refetch } = await show();
    await saveElsewhere(api, { usdToIqd: 1600 });
    await refetch();
    expect(field(RATE).value).toBe('1600');
    expect(screen.queryByText(CONFLICT)).toBeNull();
  });

  it('keeps editing when only something outside the form changed', async () => {
    const { api, refetch } = await show();
    type(RATE, '1700');
    const { featureFlags } = await api.staff.getSettings();
    await saveElsewhere(api, { featureFlags: { ...featureFlags, sampleFlag: true } });
    await refetch();
    expect(screen.queryByText(CONFLICT)).toBeNull();
    save();
    await waitFor(async () => {
      expect((await api.staff.getSettings()).usdToIqd).toBe(1700);
    });
  });
});
