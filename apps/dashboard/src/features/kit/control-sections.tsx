'use client';

import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Checkbox, Field, Input, Select, Switch, Tabs, Textarea, toast } from '@/ui';
import { Section } from './section';

const PROPERTY_TYPES = ['house', 'apartment', 'farm'] as const;

const Buttons = () => {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return (
    <Section name="Button, Badge, Toast">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          isLoading={isSaving}
          onClick={() => {
            setIsSaving(true);
            timer.current = setTimeout(() => {
              setIsSaving(false);
              toast.success(t('dashboard.form.published'));
            }, 900);
          }}
        >
          <Plus aria-hidden className="size-4" />
          {t('actions.save')}
        </Button>
        <Button variant="secondary">
          <Search aria-hidden className="size-4" />
          {t('actions.retry')}
        </Button>
        <Button variant="ghost">{t('actions.cancel')}</Button>
        <Button variant="danger">{t('actions.clear')}</Button>
        <Button isLoading aria-label={t('states.loading')}>
          {t('actions.save')}
        </Button>
        <Button disabled>{t('actions.save')}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge tone="success">{t('status.new')}</Badge>
        <Badge tone="warning">{t('status.reserved')}</Badge>
        <Badge>{t('status.sold')}</Badge>
        <Badge tone="accent">{t('card.tourBadge')}</Badge>
        <Badge tone="danger">{t('states.errorTitle')}</Badge>
      </div>
    </Section>
  );
};

const Fields = () => {
  const { t } = useTranslation();
  return (
    <Section name="Field, Input, Textarea, Select, Checkbox, Switch">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label={t('dashboard.form.title')} hint={t('dashboard.form.titleHint')}>
          {(control) => <Input {...control} />}
        </Field>
        <Field label={t('dashboard.form.title')} error={t('phone.invalid')}>
          {(control) => <Input {...control} defaultValue="UPL" />}
        </Field>
        <Field label={t('dashboard.form.type')}>
          {(control) => (
            <Select
              {...control}
              placeholder={t('dashboard.form.choose')}
              options={PROPERTY_TYPES.map((value) => ({ value, label: t(`types.${value}`) }))}
            />
          )}
        </Field>
        <Field label={t('phone.label')}>
          {(control) => (
            <Input {...control} type="tel" dir="ltr" inputMode="tel" placeholder="0750 000 0000" />
          )}
        </Field>
        <div className="md:col-span-2">
          <Field label={t('dashboard.form.notes')}>{(control) => <Textarea {...control} />}</Field>
        </div>
        <Checkbox label={t('card.hasTour')} defaultChecked />
        <Switch label={t('dashboard.form.published')} defaultChecked />
      </div>
    </Section>
  );
};

const TabsSection = () => {
  const { t } = useTranslation();
  return (
    <Section name="Tabs">
      <Tabs
        label={t('dashboard.table.status')}
        defaultValue="buy"
        tabs={(['buy', 'installments', 'rent'] as const).map((value) => ({
          value,
          label: t(`deal.${value}`),
          content: <p className="text-body text-text-3">{t(`deal.${value}`)}</p>,
        }))}
      />
    </Section>
  );
};

export const ControlSections = () => (
  <>
    <Buttons />
    <Fields />
    <TabsSection />
  </>
);
