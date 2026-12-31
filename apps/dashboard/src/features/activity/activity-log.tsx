'use client';

import { useActivity } from '@uplink/api-client';
import {
  type ActivityEntity,
  activityEntitySchema,
  type ActivityEntry,
  type ActivityQuery,
} from '@uplink/contracts';
import { formatDateTime, isolate } from '@uplink/i18n';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMembers } from '@/lib/directory';
import { useLocale } from '@/lib/use-locale';
import { EmptyState, ErrorState, Field, LoadingRows, Select, LoadMore } from '@/ui';
import { isChangeOnly, isKnownField, valueText } from './change-words';
import { useValueWords } from './use-value-words';

const ALL = 'all';

const Filters = ({
  query,
  onChange,
}: {
  readonly query: ActivityQuery;
  readonly onChange: (query: ActivityQuery) => void;
}) => {
  const { t } = useTranslation();
  const team = useMembers();
  return (
    <div className="flex flex-wrap gap-4">
      <div className="w-60">
        <Field label={t('dashboardActivity.entityFilter')}>
          {(control) => (
            <Select<ActivityEntity | typeof ALL>
              {...control}
              placeholder={t('dashboardActivity.allEntities')}
              value={query.entity ?? ALL}
              options={[
                { value: ALL, label: t('dashboardActivity.allEntities') },
                ...activityEntitySchema.options.map((entity) => ({
                  value: entity,
                  label: t(`dashboardActivity.entities.${entity}`),
                })),
              ]}
              onValueChange={(entity) => {
                onChange({
                  ...(query.actorId !== undefined && { actorId: query.actorId }),
                  ...(entity !== ALL && { entity }),
                });
              }}
            />
          )}
        </Field>
      </div>
      <div className="w-60">
        <Field label={t('dashboardActivity.actorFilter')}>
          {(control) => (
            <Select
              {...control}
              placeholder={t('dashboardActivity.everyone')}
              value={query.actorId ?? ALL}
              options={[
                { value: ALL, label: t('dashboardActivity.everyone') },
                ...team.all.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              onValueChange={(actorId) => {
                onChange({
                  ...(query.entity !== undefined && { entity: query.entity }),
                  ...(actorId !== ALL && { actorId }),
                });
              }}
            />
          )}
        </Field>
      </div>
    </div>
  );
};

const Entry = ({ entry }: { readonly entry: ActivityEntry }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const words = useValueWords(entry.entity);
  const fieldName = (field: string) =>
    isKnownField(field) ? t(`dashboardActivity.fields.${field}`) : field;

  return (
    <li className="flex flex-col gap-1 rounded-input border border-line bg-surface p-3">
      <p className="text-body">
        {/* The settings are one record; its stored label is not a word for people. */}
        {entry.entity === 'settings'
          ? t('dashboardActivity.settingsChanged', { actor: entry.actor.name })
          : t(`dashboardActivity.actions.${entry.action}`, {
              actor: entry.actor.name,
              entity: t(`dashboardActivity.entity.${entry.entity}`),
              label: isolate(entry.entityLabel),
            })}
      </p>
      {entry.changes.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-caption text-text-2">
          {entry.changes.map((change) => (
            <li key={change.field}>
              {isChangeOnly(change.field)
                ? t('dashboardActivity.changedOnly', { field: fieldName(change.field) })
                : t('dashboardActivity.change', {
                    field: fieldName(change.field),
                    before: isolate(valueText(change.field, change.before, words)),
                    after: isolate(valueText(change.field, change.after, words)),
                  })}
            </li>
          ))}
        </ul>
      )}
      <time dateTime={entry.at} className="text-caption text-text-3">
        {formatDateTime(new Date(entry.at), locale)}
      </time>
    </li>
  );
};

/** Who changed what and when, newest first, filtered by record and by person. */
export const ActivityLog = () => {
  const { t } = useTranslation();
  const headingId = useId();
  const [query, setQuery] = useState<ActivityQuery>({});
  const activity = useActivity(query);
  const entries = activity.data?.pages.flatMap(({ items }) => items) ?? [];
  const isFiltered = query.entity !== undefined || query.actorId !== undefined;
  const body = () => {
    if (activity.isPending) return <LoadingRows />;
    if (activity.data === undefined) return <ErrorState onRetry={() => void activity.refetch()} />;
    if (entries.length === 0) {
      return isFiltered ? (
        <EmptyState
          title={t('dashboardActivity.noMatchTitle')}
          body={t('dashboardActivity.noMatchBody')}
        />
      ) : (
        <EmptyState
          title={t('dashboardActivity.emptyTitle')}
          body={t('dashboardActivity.emptyBody')}
        />
      );
    }
    return (
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="sr-only">
          {t('dashboardActivity.list')}
        </h2>
        <ol className="flex flex-col gap-2">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ol>
      </section>
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <Filters query={query} onChange={setQuery} />
      {body()}
      <LoadMore list={activity} label={t('dashboardActivity.more')} />
    </div>
  );
};
