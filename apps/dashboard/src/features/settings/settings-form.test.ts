import { createSampleApi } from '@uplink/api-client/sample';
import { updateSettingsRequestSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { checkSettings, formOf } from './settings-form';

const sampleSettings = () => createSampleApi().staff.getSettings();

describe('checkSettings', () => {
  it('sends back what it read, unchanged, as a valid request', async () => {
    const settings = await sampleSettings();
    const checked = checkSettings(formOf(settings), settings);
    if (!('request' in checked)) throw new Error('The sample settings are valid.');
    expect(updateSettingsRequestSchema.parse(checked.request)).toEqual(checked.request);
    expect(checked.request.contact).toEqual(settings.contact);
    expect(checked.request.version).toBe(settings.version);
  });

  it('reads Arabic digits, spaces and a leading zero', async () => {
    const settings = await sampleSettings();
    const checked = checkSettings(
      { ...formOf(settings), phone: '٠٧٥٠ ١٢٣ ٤٥٦٧', rate: '1,480', ios: '١.٢.٠' },
      settings,
    );
    if (!('request' in checked)) throw new Error('These are valid.');
    expect(checked.request.contact.phone).toBe('+9647501234567');
    expect(checked.request.usdToIqd).toBe(1480);
    expect(checked.request.minSupportedVersion.ios).toBe('1.2.0');
  });

  it('names every field that is wrong', async () => {
    const settings = await sampleSettings();
    const checked = checkSettings(
      { phone: '123', whatsapp: '', email: 'hello', ios: '1.2', android: 'x', rate: '50' },
      settings,
    );
    expect(checked).toEqual({
      problems: {
        phone: 'phone',
        whatsapp: 'phone',
        email: 'email',
        ios: 'version',
        android: 'version',
        rate: 'rate',
      },
    });
  });
});
