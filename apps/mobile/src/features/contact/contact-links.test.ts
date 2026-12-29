import { dialUrl, whatsappUrl } from './contact-links';

describe('contact links', () => {
  it('dials the E.164 number', () => {
    expect(dialUrl('+9647500000100')).toBe('tel:+9647500000100');
  });

  it('opens WhatsApp with digits only and the message encoded', () => {
    const url = whatsappUrl('+9647500000101', 'سڵاو، UPL-0001 & more?');
    expect(url.startsWith('https://wa.me/9647500000101?text=')).toBe(true);
    const text = new URL(url).searchParams.get('text');
    expect(text).toBe('سڵاو، UPL-0001 & more?');
  });
});
