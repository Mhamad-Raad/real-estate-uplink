import { createIdempotencyKey, useAppConfig, useCreateLead } from '@uplink/api-client';
import { formatPhone, isolateLtr } from '@uplink/i18n';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useToast } from '@/ui';
import { dialUrl, whatsappUrl } from './contact-links';

type Channel = 'call' | 'whatsapp';

/**
 * Where a problem is told: a toast on a screen, or a line kept on screen in a sheet, which iOS
 * draws above the app's toasts.
 */
type Report = 'toast' | 'inline';

/**
 * Only counts the tap. Whether it is stored must never stand between the customer and us, so a
 * failure stays in the mutation state and the call or chat opens anyway.
 */
const useRecordTap = (code: string | undefined) => {
  const locale = useLocale();
  const lead = useCreateLead();
  return (channel: Channel) => {
    if (code === undefined) return;
    const request = { channel, listingCode: code, locale };
    lead.mutate({ request, idempotencyKey: createIdempotencyKey() });
  };
};

type OpenResult = { readonly onOpened: () => void; readonly onFailed: () => void };

/** Opens a link; a second tap while the dialer or WhatsApp is still opening is the same tap. */
const useOpenOnce = () => {
  const opening = useRef(false);
  return (url: string, { onOpened, onFailed }: OpenResult) => {
    if (opening.current) return;
    opening.current = true;
    Linking.openURL(url)
      .then(onOpened, onFailed)
      .finally(() => {
        opening.current = false;
      });
  };
};

/**
 * Call and WhatsApp to our own numbers from the app config. Owners' numbers never reach the app.
 * With a house code, each tap is recorded as a lead without contact details (PLAN §6).
 */
export const useContactActions = (code: string | undefined, report: Report = 'toast') => {
  const { t } = useTranslation();
  const toast = useToast();
  const config = useAppConfig();
  const record = useRecordTap(code);
  const [problem, setProblem] = useState<string | null>(null);
  const openOnce = useOpenOnce();
  const contact = config.data?.contact;
  const tell = (text: string) => {
    if (report === 'toast') toast({ text, tone: 'error' });
    else setProblem(text);
  };

  const chatText = () =>
    code === undefined
      ? t('contact.whatsappGeneral')
      : t('contact.whatsappHouse', { code: isolateLtr(code) });

  const open = (channel: Channel) => {
    setProblem(null);
    if (!contact) {
      tell(t('contact.notReady'));
      void config.refetch();
      return;
    }
    const number = channel === 'call' ? contact.phone : contact.whatsapp;
    const url = channel === 'call' ? dialUrl(number) : whatsappUrl(number, chatText());
    openOnce(url, {
      onOpened: () => {
        record(channel);
      },
      onFailed: () => {
        const failed = channel === 'call' ? 'contact.callFailed' : 'contact.whatsappFailed';
        tell(t(failed, { phone: formatPhone(number) }));
      },
    });
  };

  return {
    /** The last problem, when problems are told inline. */
    problem,
    /** Our numbers are still loading. */
    isLoading: config.isPending,
    /** Our numbers did not load. */
    isFailed: config.isError && contact === undefined,
    retry: () => {
      void config.refetch();
    },
    call: () => {
      open('call');
    },
    whatsapp: () => {
      open('whatsapp');
    },
  };
};
