import { fireEvent, render, screen } from '@testing-library/react';
import { UplinkApiError, UplinkApiProvider } from '@uplink/api-client';
import { createSampleApi, type SampleApi } from '@uplink/api-client/sample';
import { messages } from '@uplink/i18n/messages';
import { describe, expect, it, vi } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { ConvertForm } from './convert-form';

const words = messages.en.dashboardSubmissions;

const show = async (api: SampleApi) => {
  const [submission] = (await api.staff.listSubmissions({ status: 'visit_planned' }, {})).items;
  if (!submission) throw new Error('The samples have a planned visit.');
  const onSend = vi.fn();
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <UplinkApiProvider api={api}>
        <ConvertForm submission={submission} isSaving={false} onSend={onSend} />
      </UplinkApiProvider>
    </TranslatorProvider>,
  );
  const field = screen.getByLabelText<HTMLInputElement>(words.pickHouse);
  const submit = () => {
    const { form } = field;
    if (!form) throw new Error('The code sits in a form.');
    fireEvent.submit(form);
  };
  fireEvent.change(field, { target: { value: 'UPL-0010' } });
  return { onSend, submit };
};

describe('ConvertForm', () => {
  it('ignores a send while the house is looked up', async () => {
    const api = createSampleApi();
    api.controls.setLatency(40);
    const { onSend, submit } = await show(api);
    submit();
    expect(screen.queryByText(words.houseNeeded)).toBeNull();
    await screen.findByText(/^Links to: /);
    submit();
    expect(onSend).toHaveBeenCalledOnce();
  });

  it('says that a lookup failed instead of asking for a code, and tries again', async () => {
    const api = createSampleApi();
    vi.spyOn(api.staff, 'listListings').mockRejectedValueOnce(
      new UplinkApiError('FORBIDDEN', 'No'),
    );
    const { onSend, submit } = await show(api);
    await screen.findByText(words.failed);
    submit();
    await screen.findByText(/^Links to: /);
    expect(onSend).not.toHaveBeenCalled();
    submit();
    expect(onSend).toHaveBeenCalledOnce();
  });
});
