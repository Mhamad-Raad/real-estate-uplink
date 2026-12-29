'use client';

import { useSettings } from '@uplink/api-client';
import { isExchangeRateStale, STALE_RATE_DAYS, type StaffSettings } from '@uplink/contracts';
import { formatDate, formatNumber } from '@uplink/i18n';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { Button, ErrorState, Field, Input, LoadingRows, ReloadNote } from '@/ui';
import type {
  SettingsField,
  SettingsForm,
  SettingsProblem,
  SettingsProblems,
} from './settings-form';
import { type ReloadSettings, useSettingsForm } from './use-settings-form';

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
  readonly problems: SettingsProblems;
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
  onReload,
}: {
  readonly settings: StaffSettings;
  readonly onReload: ReloadSettings;
}) => {
  const { t } = useTranslation();
  const canEdit = useCan('editAreasAndSettings');
  const { base, form, problems, change, save, reload, ...state } = useSettingsForm(
    settings,
    onReload,
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {!canEdit && (
        <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardSettings.readOnly')}
        </p>
      )}
      <fieldset disabled={!canEdit || state.isSaving} className="flex min-w-0 flex-col gap-8">
        <Fields settings={base} form={form} problems={problems} onChange={change} />
      </fieldset>
      {state.hasConflict && (
        <ReloadNote
          title={t('dashboardSettings.conflictTitle')}
          body={t('dashboardSettings.conflictBody')}
          reloadLabel={t('dashboardSettings.reload')}
          isReloading={state.isReloading}
          onReload={() => {
            void reload();
          }}
        />
      )}
      {canEdit && (
        <Button type="submit" isLoading={state.isSaving} className="self-start">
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
      <Loaded
        settings={settings.data}
        onReload={async () => {
          const fresh = await settings.refetch();
          // After a failed read the old settings are still there; they are not a fresh answer.
          return fresh.isSuccess ? fresh.data : undefined;
        }}
      />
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
