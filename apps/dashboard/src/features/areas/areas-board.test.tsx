import { fireEvent, render, screen } from '@testing-library/react';
import { UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { StaffArea } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it } from 'vitest';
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
