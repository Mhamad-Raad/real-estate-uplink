'use client';

import { useUpdateSettings } from '@uplink/api-client';
import { settingsRuleCodes, type StaffSettings } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { refusedRuleOf, writeErrorOf } from '@/lib/write-error';
import { toast } from '@/ui';
import {
  checkSettings,
  formOf,
  isSameForm,
  type SettingsField,
  type SettingsProblems,
} from './settings-form';

/** Reads the settings again; resolves with the fresh ones, or undefined when that failed. */
export type ReloadSettings = () => Promise<StaffSettings | undefined>;

/**
 * The form as typed, and the settings it was read from (their version is what a save sends). Newer
 * settings from elsewhere are followed while nothing was typed, or when no field of this form
 * changed in them. Otherwise it is a conflict: what was typed stays until the member reloads.
 */
const useFormOnBase = (settings: StaffSettings, isSaving: boolean) => {
  const [base, setBase] = useState(settings);
  const [form, setForm] = useState(() => formOf(settings));
  const [problems, setProblems] = useState<SettingsProblems>({});
  const [hasConflict, setHasConflict] = useState(false);
  const startFrom = (next: StaffSettings) => {
    setBase(next);
    setForm(formOf(next));
    setProblems({});
    setHasConflict(false);
  };
  // While a save runs, its own result reaches the cache before the save settles; wait for it.
  if (settings.version > base.version && !isSaving) {
    const start = formOf(base);
    const newer = formOf(settings);
    if (isSameForm(form, start) || isSameForm(form, newer)) {
      startFrom(settings);
    } else if (isSameForm(start, newer)) {
      setBase(settings);
      setHasConflict(false);
    } else if (!hasConflict) {
      setHasConflict(true);
    }
  }
  useLeaveGuard(!isSameForm(form, formOf(base)));
  return { base, form, setForm, problems, setProblems, hasConflict, setHasConflict, startFrom };
};

/** Reads the settings again and starts over from them; when that fails, what was typed stays. */
const useReload = (onReload: ReloadSettings, startFrom: (fresh: StaffSettings) => void) => {
  const { t } = useTranslation();
  const [isReloading, setIsReloading] = useState(false);
  const reload = async () => {
    setIsReloading(true);
    const fresh = await onReload();
    setIsReloading(false);
    if (fresh === undefined) toast.error(t('dashboardSettings.failed'));
    else startFrom(fresh);
  };
  return { reload, isReloading };
};

/** Editing the company settings, saving them with the version read, and what stopped a save. */
export const useSettingsForm = (settings: StaffSettings, onReload: ReloadSettings) => {
  const { t } = useTranslation();
  const update = useUpdateSettings();
  const { base, form, setForm, problems, setProblems, hasConflict, setHasConflict, startFrom } =
    useFormOnBase(settings, update.isPending);
  const { reload, isReloading } = useReload(onReload, startFrom);

  const onError = (error: unknown) => {
    if (writeErrorOf(error) === 'conflict') {
      setHasConflict(true);
      return;
    }
    const rule = refusedRuleOf(error, settingsRuleCodes);
    toast.error(
      t(rule === undefined ? 'dashboardSettings.failed' : `dashboardSettings.rules.${rule}`),
    );
  };

  const save = () => {
    const checked = checkSettings(form, base);
    if ('problems' in checked) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    update.mutate(checked.request, {
      onSuccess: (saved) => {
        startFrom(saved);
        toast.success(t('dashboardSettings.saved'));
      },
      onError,
    });
  };

  return {
    base,
    form,
    problems,
    hasConflict,
    isSaving: update.isPending,
    isReloading,
    change: (field: SettingsField, value: string) => {
      setForm((typed) => ({ ...typed, [field]: value }));
    },
    save,
    reload,
  };
};
