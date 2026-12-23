import { isUplinkApiError } from '@uplink/api-client';
import {
  type ApiErrorCode,
  type CreateLeadRequest,
  createLeadRequestSchema,
  type Locale,
  type PreferredTime,
} from '@uplink/contracts';
import { normalizePhone } from '@uplink/i18n';

export type CallbackValues = {
  readonly name: string;
  readonly phone: string;
  readonly time: PreferredTime;
};

export type CallbackProblems = {
  readonly name?: 'missing' | 'invalid';
  readonly phone?: 'missing' | 'invalid';
};

type CallbackRequest = Extract<CreateLeadRequest, { channel: 'callback' }>;

type Checked =
  | { readonly request: CallbackRequest; readonly problems: null }
  | { readonly request: null; readonly problems: CallbackProblems };

const problemOf = (text: string, isValid: boolean) => {
  if (text.trim() === '') return 'missing';
  return isValid ? undefined : 'invalid';
};

/** The call-back request, checked with the same schema the API uses, or what is wrong with it. */
export const checkCallback = (values: CallbackValues, code: string, locale: Locale): Checked => {
  const phone = normalizePhone(values.phone);
  const parsed = createLeadRequestSchema.safeParse({
    channel: 'callback',
    listingCode: code,
    locale,
    name: values.name,
    phone: phone ?? values.phone,
    preferredTime: values.time,
  });
  if (parsed.success && parsed.data.channel === 'callback') {
    return { request: parsed.data, problems: null };
  }
  const failed = new Set(parsed.error?.issues.map(({ path }) => path[0]));
  const name = problemOf(values.name, !failed.has('name'));
  const phoneProblem = problemOf(values.phone, phone !== null && !failed.has('phone'));
  return {
    request: null,
    problems: {
      ...(name !== undefined && { name }),
      ...(phoneProblem !== undefined && { phone: phoneProblem }),
    },
  };
};

export type SendErrorKey =
  | 'contact.errors.rateLimited'
  | 'contact.errors.gone'
  | 'contact.errors.invalid'
  | 'contact.errors.network'
  | 'states.errorBody';

const keyForCode = (code: ApiErrorCode): SendErrorKey => {
  switch (code) {
    case 'RATE_LIMITED':
      return 'contact.errors.rateLimited';
    case 'NOT_FOUND':
    case 'LISTING_STATUS_INVALID':
      return 'contact.errors.gone';
    case 'VALIDATION_FAILED':
      return 'contact.errors.invalid';
    case 'NETWORK':
      return 'contact.errors.network';
    case 'UNAUTHENTICATED':
    case 'FORBIDDEN':
    case 'VERSION_CONFLICT':
    case 'LISTING_PRICE_INVALID':
    case 'UPDATE_REQUIRED':
    case 'INTERNAL':
      return 'states.errorBody';
  }
};

/** The words for a failed send, chosen by the error code. */
export const sendErrorKey = (error: unknown): SendErrorKey =>
  isUplinkApiError(error) ? keyForCode(error.code) : 'states.errorBody';
