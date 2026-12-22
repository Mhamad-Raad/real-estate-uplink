import { z } from 'zod';

const IRAQI_MOBILE = /^\+9647\d{9}$/;
const FOREIGN = /^\+(?!964)[1-9]\d{7,14}$/;

/**
 * A phone number in E.164, as `normalizePhone` in `@uplink/i18n` writes it: +9647XXXXXXXXX for
 * Iraqi mobiles, or a number in another country. Apps normalize what people type before sending.
 */
export const phoneSchema = z
  .e164()
  .refine(
    (phone) => IRAQI_MOBILE.test(phone) || FOREIGN.test(phone),
    'Not a phone number we can call.',
  );

export type Phone = z.infer<typeof phoneSchema>;
