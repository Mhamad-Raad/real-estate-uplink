import { useCreateLead } from '@uplink/api-client';
import { LEAD_LIMITS, type PreferredTime, preferredTimeSchema } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { formatPhone } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View } from 'react-native';
import { haptics } from '@/lib/haptics';
import { useLocale } from '@/lib/locale';
import { AppText, Button, Chip, PhoneField, SuccessState, TextField } from '@/ui';
import {
  type CallbackProblems,
  type CallbackValues,
  checkCallback,
  sendErrorKey,
} from './callback-request';
import { useSendKey } from './use-send-key';

const TIMES = preferredTimeSchema.options;

const TimeChips = ({
  value,
  isLocked,
  onChange,
}: {
  readonly value: PreferredTime;
  readonly isLocked: boolean;
  readonly onChange: (time: PreferredTime) => void;
}) => {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <AppText variant="caption" tone="text3">
        {t('contact.callBack.time')}
      </AppText>
      <View
        pointerEvents={isLocked ? 'none' : 'auto'}
        accessibilityState={{ disabled: isLocked }}
        style={[styles.chips, isLocked && styles.locked]}
      >
        {TIMES.map((time) => (
          <Chip
            key={time}
            label={t(`contact.callBack.times.${time}`)}
            isActive={value === time}
            onPress={() => {
              onChange(time);
            }}
            testID={`callback-time-${time}`}
          />
        ))}
      </View>
    </View>
  );
};

type FieldsProps = {
  readonly values: CallbackValues;
  readonly problems: CallbackProblems | null;
  readonly isLocked: boolean;
  readonly onChange: (next: Partial<CallbackValues>) => void;
};

/** Name and number. The number field itself says when it is not a number we can call. */
const ContactFields = ({ values, problems, isLocked, onChange }: FieldsProps) => {
  const { t } = useTranslation();
  const nameError = {
    missing: t('contact.callBack.nameMissing'),
    invalid: t('contact.errors.invalid'),
  };
  return (
    <>
      <TextField
        label={t('contact.callBack.name')}
        value={values.name}
        onChangeText={(name) => {
          onChange({ name });
        }}
        error={problems?.name && nameError[problems.name]}
        maxLength={LEAD_LIMITS.name}
        autoComplete="name"
        textContentType="name"
        editable={!isLocked}
        testID="callback-name"
      />
      <View style={styles.field}>
        <PhoneField
          value={values.phone}
          onChangeText={(phone) => {
            onChange({ phone });
          }}
          isEditable={!isLocked}
        />
        {problems?.phone === 'missing' && (
          <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {t('contact.callBack.phoneMissing')}
          </AppText>
        )}
      </View>
    </>
  );
};

type CallbackFormProps = { readonly code: string; readonly onDone: () => void };

/** Name, number and a good time; we call back. Sent once per answers, however often it is tapped. */
export const CallbackForm = ({ code, onDone }: CallbackFormProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const [values, setValues] = useState<CallbackValues>({ name: '', phone: '', time: 'any' });
  const [isChecked, setIsChecked] = useState(false);
  const lead = useCreateLead();
  const { request, problems } = checkCallback(values, code, locale);
  // Keyed on what is sent, so 0750 123 4567 and 07501234567 are the same send.
  const key = useSendKey(JSON.stringify(request ?? values));

  if (lead.isSuccess && lead.variables.request.channel === 'callback') {
    const { phone } = lead.variables.request;
    return (
      <SuccessState
        title={t('contact.callBack.sentTitle')}
        body={t('contact.callBack.sentBody', { phone: formatPhone(phone) })}
        action={{ label: t('contact.callBack.done'), onPress: onDone }}
      />
    );
  }

  const send = () => {
    Keyboard.dismiss();
    setIsChecked(true);
    if (!request) return;
    lead.mutate({ request, idempotencyKey: key }, { onSuccess: haptics.success });
  };
  const change = (next: Partial<CallbackValues>) => {
    setValues({ ...values, ...next });
    if (lead.isError) lead.reset();
  };
  return (
    <View style={styles.form} testID="callback-form">
      <View style={styles.field}>
        <AppText variant="title3" accessibilityRole="header">
          {t('contact.callBack.title')}
        </AppText>
        <AppText tone="text3">{t('contact.callBack.body')}</AppText>
      </View>
      <ContactFields
        values={values}
        problems={isChecked ? problems : null}
        isLocked={lead.isPending}
        onChange={change}
      />
      <TimeChips
        value={values.time}
        isLocked={lead.isPending}
        onChange={(time) => {
          change({ time });
        }}
      />
      {lead.isError && (
        <AppText tone="danger" accessibilityRole="alert" testID="callback-error">
          {t(sendErrorKey(lead.error))}
        </AppText>
      )}
      <Button
        label={t('contact.callBack.send')}
        icon="call"
        onPress={send}
        isLoading={lead.isPending}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  form: { gap: space[5] },
  field: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  locked: { opacity: 0.5 },
});
