import { createIdempotencyKey, useAppConfig, useCreateLead } from '@uplink/api-client';
import { formatPhone, isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { useLocale } from '@/lib/locale';
import { useToast } from '@/ui';
import { dialUrl, whatsappUrl } from './contact-links';

type Channel = 'call' | 'whatsapp';

/**
 * Call and WhatsApp to our own numbers from the app config. Owners' numbers never reach the app.
 * With a house code, each tap is recorded as a lead without contact details (PLAN §6).
 */
export const useContactActions = (code: string | undefined) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const toast = useToast();
  const config = useAppConfig();
  const lead = useCreateLead();
  const contact = config.data?.contact;

  const record = (channel: Channel) => {
    if (code === undefined) return;
    // Only counts the tap. Whether it is stored must never stand between the customer and us,
    // so a failure stays in the mutation state and the call or chat opens anyway.
    lead.mutate({
      request: { channel, listingCode: code, locale },
      idempotencyKey: createIdempotencyKey(),
    });
  };

  const open = (channel: Channel) => {
    if (!contact) {
      toast({ text: t('contact.notReady'), tone: 'error' });
      void config.refetch();
      return;
    }
    const number = channel === 'call' ? contact.phone : contact.whatsapp;
    const message =
      code === undefined
        ? t('contact.whatsappGeneral')
        : t('contact.whatsappHouse', { code: isolateLtr(code) });
    const url = channel === 'call' ? dialUrl(number) : whatsappUrl(number, message);
    record(channel);
    Linking.openURL(url).catch(() => {
      const failed = channel === 'call' ? 'contact.callFailed' : 'contact.whatsappFailed';
      toast({ text: t(failed, { phone: formatPhone(number) }), tone: 'error' });
    });
  };

  return {
    /** Our numbers are still loading; the buttons still answer, with a message. */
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
