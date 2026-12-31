import { render, screen } from '@testing-library/react';
import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { ActivityEntry } from '@uplink/contracts';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { ActivityLog } from './activity-log';

const words = messages.ckb.dashboardActivity;

const show = async (entry: Pick<ActivityEntry, 'entity' | 'entityLabel' | 'changes'>) => {
  const api = createSampleApi();
  const [sample] = (await api.staff.listActivity({}, { limit: 1 })).items;
  if (!sample) throw new Error('The samples have activity.');
  const items = [{ ...sample, action: 'update' as const, ...entry }];
  vi.spyOn(api.staff, 'listActivity').mockResolvedValue({ items, nextCursor: null });
  render(
    <TranslatorProvider locale="ckb" words={messages.ckb}>
      <UplinkApiProvider api={api}>
        <ActivityLog />
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  return (await screen.findByRole('region', { name: words.list })).textContent;
};

describe('the activity log in Kurdish', () => {
  it('names a settings change without the stored label', async () => {
    const text = await show({ entity: 'settings', entityLabel: 'Settings', changes: [] });
    expect(text).not.toMatch(/settings/i);
    expect(text).toContain('ڕێکخستنەکانی گۆڕی');
  });

  it('says that an area was archived, in words', async () => {
    const changes = [{ field: 'archived', before: false, after: true }];
    const text = await show({ entity: 'area', entityLabel: 'سەرچنار', changes });
    expect(text).not.toContain('archived');
    expect(text).toContain(words.yes);
  });

  it.each(['photos', 'featured'])('says only that %s changed', async (field) => {
    const changes = [{ field, before: null, after: null }];
    const text = await show({ entity: 'listing', entityLabel: 'UPL-0001', changes });
    expect(text).not.toContain(field);
    expect(text).not.toContain(words.nothing);
  });
});
