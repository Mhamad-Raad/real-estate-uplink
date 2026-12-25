'use client';

import { useSettings, useUpdateSettings } from '@uplink/api-client';
import { isExchangeRateStale, STALE_RATE_DAYS, type StaffSettings } from '@uplink/contracts';
import { formatDate, formatNumber } from '@uplink/i18n';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { writeErrorOf } from '@/lib/write-error';
import { Button, ErrorState, Field, Input, LoadingRows, toast } from '@/ui';
import {
  checkSettings,
  formOf,
  type SettingsField,
  type SettingsForm,
  type SettingsProblem,
} from './settings-form';

const RATE_LIMITS = { min: formatNumber(100), max: formatNumber(100_000) };

const PROBLEM_WORD = {
  phone: 'phone.invalid',
  email: 'dashboardSettings.emailInvalid',
  version: 'dashboardSettings.versionInvalid',
  rate: 'dashboardSettings.rateInvalid',
} as const satisfies Record<SettingsProblem, string>;

const Group = ({
  title,
  hint,
  children,
}: {
  readonly title: string;
  readonly hint?: string;
  readonly children: ReactNode;
}) => {
  const headingId = useId();
  return (
    <fieldset aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <legend id={headingId} className="text-body-strong">
        {title}
      </legend>
      {hint !== undefined && <p className="-mt-2 text-caption text-text-3">{hint}</p>}
      {children}
    </fieldset>
  );
};

type FormProps = {
  readonly form: SettingsForm;
  readonly problems: Partial<Record<SettingsField, SettingsProblem>>;
  readonly onChange: (field: SettingsField, value: string) => void;
};

const useTextField = ({ form, problems, onChange }: FormProps) => {
  const { t } = useTranslation();
  return (
    field: SettingsField,
    label: string,
    input: {
      readonly dir: 'ltr' | 'auto';
      readonly type?: string;
      readonly inputMode?: 'tel' | 'numeric' | 'decimal' | 'email';
    },
  ) => {
    const problem = problems[field];
    return (
      <Field
        label={label}
        {...(problem !== undefined && { error: t(PROBLEM_WORD[problem], RATE_LIMITS) })}
      >
        {(control) => (
          <Input
            {...control}
            {...input}
            value={form[field]}
            onChange={(event) => {
              onChange(field, event.target.value);
            }}
          />
        )}
      </Field>
    );
  };
};

const RateNote = ({ settings }: { readonly settings: StaffSettings }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const isStale = isExchangeRateStale(settings.usdToIqdUpdatedAt, new Date());
  return (
    <>
      <p className="text-caption text-text-3">
        {t('dashboardSettings.lastUpdated', {
          date: formatDate(new Date(settings.usdToIqdUpdatedAt), locale),
        })}
      </p>
      {isStale && (
        <p role="alert" className="rounded-input border border-warning bg-surface-2 p-3 text-body">
          {t('dashboardSettings.stale', { days: formatNumber(STALE_RATE_DAYS) })}
        </p>
      )}
    </>
  );
};

const Fields = (props: FormProps & { readonly settings: StaffSettings }) => {
  const { t } = useTranslation();
  const text = useTextField(props);
  return (
    <>
      <Group title={t('dashboardSettings.contact')}>
        {text('phone', t('dashboardSettings.phone'), { dir: 'ltr', type: 'tel', inputMode: 'tel' })}
        {text('whatsapp', t('dashboardSettings.whatsapp'), {
          dir: 'ltr',
          type: 'tel',
          inputMode: 'tel',
        })}
        {text('email', t('dashboardSettings.email'), {
          dir: 'ltr',
          type: 'email',
          inputMode: 'email',
        })}
      </Group>
      <Group title={t('dashboardSettings.versions')} hint={t('dashboardSettings.versionsHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('ios', t('dashboardSettings.ios'), { dir: 'ltr', inputMode: 'decimal' })}
          {text('android', t('dashboardSettings.android'), { dir: 'ltr', inputMode: 'decimal' })}
        </div>
      </Group>
      <Group title={t('dashboardSettings.rate')} hint={t('dashboardSettings.rateHint')}>
        {text('rate', t('dashboardSettings.usdToIqd'), { dir: 'ltr', inputMode: 'numeric' })}
        <RateNote settings={props.settings} />
      </Group>
    </>
  );
};

const Loaded = ({
  settings,
  refetch,
}: {
  readonly settings: StaffSettings;
  readonly refetch: () => unknown;
}) => {
  const { t } = useTranslation();
  const canEdit = useCan('editAreasAndSettings');
  const update = useUpdateSettings();
  const [form, setForm] = useState(() => formOf(settings));
  const [problems, setProblems] = useState<FormProps['problems']>({});
  return (
    <form
      noValidate
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        const checked = checkSettings(form, settings);
        if ('problems' in checked) {
          setProblems(checked.problems);
          return;
        }
        setProblems({});
        update.mutate(checked.request, {
          onSuccess: () => toast.success(t('dashboardSettings.saved')),
          onError: (error) => {
            const isConflict = writeErrorOf(error) === 'conflict';
            toast.error(t(isConflict ? 'dashboardSettings.conflict' : 'dashboardSettings.failed'));
            if (isConflict) void refetch();
          },
        });
      }}
    >
      {!canEdit && (
        <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardSettings.readOnly')}
        </p>
      )}
      <fieldset disabled={!canEdit || update.isPending} className="flex min-w-0 flex-col gap-8">
        <Fields
          settings={settings}
          form={form}
          problems={problems}
          onChange={(field, value) => {
            setForm({ ...form, [field]: value });
          }}
        />
      </fieldset>
      {canEdit && (
        <Button type="submit" isLoading={update.isPending} className="self-start">
          {t('dashboardSettings.save')}
        </Button>
      )}
    </form>
  );
};

/** What the app shows every customer: our numbers, the oldest app allowed, the exchange rate. */
export const CompanySettings = () => {
  const { t } = useTranslation();
  const settings = useSettings();
  const headingId = useId();
  const body = () => {
    if (settings.isPending) return <LoadingRows rows={7} />;
    if (settings.data === undefined) return <ErrorState onRetry={() => void settings.refetch()} />;
    return (
      <Loaded key={settings.data.version} settings={settings.data} refetch={settings.refetch} />
    );
  };
  return (
    <section aria-labelledby={headingId} className="flex max-w-xl flex-col gap-6">
      <div>
        <h2 id={headingId} className="text-title-3">
          {t('dashboardSettings.company')}
        </h2>
        <p className="text-caption text-text-3">{t('dashboardSettings.companyHint')}</p>
      </div>
      {body()}
    </section>
  );
};
