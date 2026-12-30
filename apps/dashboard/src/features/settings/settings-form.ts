import {
  appVersionSchema,
  contactSchema,
  type StaffSettings,
  type UpdateSettingsRequest,
  usdToIqdSchema,
} from '@uplink/contracts';
import { formatPhone, normalizePhone, toLatinDigits } from '@uplink/i18n';

const settingsFields = ['phone', 'whatsapp', 'email', 'ios', 'android', 'rate'] as const;
export type SettingsField = (typeof settingsFields)[number];

/** The company settings as typed: every field is text until it is checked. */
export type SettingsForm = Readonly<Record<SettingsField, string>>;

export type SettingsProblem = 'phone' | 'email' | 'version' | 'rate';

const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, '');

export const formOf = (settings: StaffSettings): SettingsForm => ({
  phone: plain(formatPhone(settings.contact.phone)),
  whatsapp: plain(formatPhone(settings.contact.whatsapp)),
  email: settings.contact.email,
  ios: settings.minSupportedVersion.ios,
  android: settings.minSupportedVersion.android,
  rate: String(settings.usdToIqd),
});

/** The fields that break a rule, each with the rule its words are picked by. */
export type SettingsProblems = Partial<Record<SettingsField, SettingsProblem>>;

/** Whether two forms hold the same text in every field. */
export const isSameForm = (a: SettingsForm, b: SettingsForm) =>
  settingsFields.every((field) => a[field] === b[field]);

type Checked =
  { readonly request: UpdateSettingsRequest } | { readonly problems: SettingsProblems };

const version = (typed: string) => {
  const text = toLatinDigits(typed).trim();
  return appVersionSchema.safeParse(text).success ? text : undefined;
};

const rate = (typed: string) => {
  const parsed = usdToIqdSchema.safeParse(Number(toLatinDigits(typed).replace(/[\s,]/g, '')));
  return parsed.success ? parsed.data : undefined;
};

/**
 * Checks the form with the shared rules and builds the whole update with the version read.
 * Phone numbers are read however they are typed (Arabic digits, spaces, 07…) and sent as E.164.
 */
export const checkSettings = (form: SettingsForm, settings: StaffSettings): Checked => {
  const phone = normalizePhone(form.phone);
  const whatsapp = normalizePhone(form.whatsapp);
  const email = form.email.trim();
  const ios = version(form.ios);
  const android = version(form.android);
  const usdToIqd = rate(form.rate);
  const problems: SettingsProblems = {
    ...(phone === null && { phone: 'phone' }),
    ...(whatsapp === null && { whatsapp: 'phone' }),
    ...(!contactSchema.shape.email.safeParse(email).success && { email: 'email' }),
    ...(ios === undefined && { ios: 'version' }),
    ...(android === undefined && { android: 'version' }),
    ...(usdToIqd === undefined && { rate: 'rate' }),
  };
  if (
    phone === null ||
    whatsapp === null ||
    ios === undefined ||
    android === undefined ||
    usdToIqd === undefined ||
    problems.email !== undefined
  ) {
    return { problems };
  }
  return {
    request: {
      version: settings.version,
      contact: { phone, whatsapp, email },
      minSupportedVersion: { ...settings.minSupportedVersion, ios, android },
      usdToIqd,
      featureFlags: settings.featureFlags,
      cityIds: settings.cityIds,
    },
  };
};
