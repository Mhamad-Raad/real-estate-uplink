import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { QrCode } from './qr-code';

// The theme has no `white` or `black` class, and a dark code on a dark card cannot be scanned.
it('draws black on a white square that covers the quiet zone, without the theme', () => {
  render(<QrCode value="otpauth://totp/Uplink:a@example.com?secret=ABC" label="QR code" />);
  const code = screen.getByRole('img', { name: 'QR code' });
  const [, , width, height] = (code.getAttribute('viewBox') ?? '').split(' ');
  const background = code.querySelector('rect');
  expect(background?.getAttribute('fill')).toBe('white');
  expect(background?.getAttribute('width')).toBe(width);
  expect(background?.getAttribute('height')).toBe(height);
  expect(code.querySelector('path')?.getAttribute('fill')).toBe('black');
});
