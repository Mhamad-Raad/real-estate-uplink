'use client';

import { useStaffListing } from '@uplink/api-client';
import { MAX_SECTION_ITEMS, pickText } from '@uplink/contracts';
import { formatNumber, isolateLtr } from '@uplink/i18n';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { codeOf } from '@/lib/listing-code';
import { useHouseByCode } from '@/lib/use-house-by-code';
import { useLocale } from '@/lib/use-locale';
import { Button, Field, Input, Skeleton } from '@/ui';
import { moveItem } from '@/lib/move-item';
import type { HouseProblem } from './section-draft';

type ManualHousesProps = {
  readonly itemIds: readonly string[];
  readonly onChange: (itemIds: readonly string[]) => void;
  readonly onAdd: (id: string) => HouseProblem | undefined;
};

const HouseItem = ({
  id,
  index,
  count,
  onMove,
  onRemove,
}: {
  readonly id: string;
  readonly index: number;
  readonly count: number;
  readonly onMove: (to: number) => void;
  readonly onRemove: () => void;
}) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const house = useStaffListing(id);
  if (house.isPending) {
    return (
      <li>
        <Skeleton className="h-12" />
      </li>
    );
  }
  // A house that cannot be read (removed, or the network failed) can still be taken out.
  const code = house.data
    ? isolateLtr(house.data.code)
    : t('dashboardHomeSections.unreadableHouse');
  return (
    <li className="flex items-center gap-1 rounded-input border border-line bg-surface p-1">
      <span className="min-w-0 flex-1 truncate px-2 text-body">
        <span className="font-mono text-text-3">{code}</span>{' '}
        {house.data && <span dir="auto">{pickText(house.data.title, locale)}</span>}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardHomeSections.houseUp', { code })}
        disabled={index === 0}
        onClick={() => {
          onMove(index - 1);
        }}
      >
        <ArrowUp aria-hidden className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardHomeSections.houseDown', { code })}
        disabled={index === count - 1}
        onClick={() => {
          onMove(index + 1);
        }}
      >
        <ArrowDown aria-hidden className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardHomeSections.removeHouse', { code })}
        onClick={onRemove}
      >
        <X aria-hidden className="size-4" />
      </Button>
    </li>
  );
};

const AddHouse = ({ onAdd }: Pick<ManualHousesProps, 'onAdd'>) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string>();
  const lookup = useHouseByCode(codeOf(typed));
  const isLooking = lookup.status === 'looking';
  const hasFailed = lookup.status === 'failed';
  const shownError = hasFailed ? t('dashboardHomeSections.failed') : error;
  const add = () => {
    if (lookup.status === 'looking') return;
    if (lookup.status === 'failed') {
      lookup.retry();
      return;
    }
    if (lookup.status !== 'found') {
      setError(t('dashboardHomeSections.notFound'));
      return;
    }
    const problem = onAdd(lookup.house.id);
    if (problem === undefined) {
      setTyped('');
      setError(undefined);
    } else {
      setError(
        problem === 'full'
          ? t('dashboardHomeSections.full', { limit: formatNumber(MAX_SECTION_ITEMS) })
          : t('dashboardHomeSections.alreadyIn'),
      );
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Field
        label={t('dashboardHomeSections.houseCode')}
        {...(shownError === undefined
          ? { hint: t('dashboardHomeSections.houseCodeHint') }
          : { error: shownError })}
      >
        {(control) => (
          <Input
            {...control}
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              add();
            }}
          />
        )}
      </Field>
      <Button variant="secondary" isLoading={isLooking} onClick={add} className="self-start">
        {hasFailed ? t('actions.retry') : t('dashboardHomeSections.addHouse')}
      </Button>
    </div>
  );
};

/** The hand-picked houses, in order, added by code. */
export const ManualHouses = ({ itemIds, onChange, onAdd }: ManualHousesProps) => {
  const { t } = useTranslation();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h3 id={headingId} className="text-body-strong">
          {t('dashboardHomeSections.houses')}
        </h3>
        <p className="text-caption text-text-3">{t('dashboardHomeSections.housesHint')}</p>
      </div>
      {itemIds.length === 0 ? (
        <p className="text-body text-text-2">{t('dashboardHomeSections.noHouses')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {itemIds.map((id, index) => (
            <HouseItem
              key={id}
              id={id}
              index={index}
              count={itemIds.length}
              onMove={(to) => {
                onChange(moveItem(itemIds, index, to));
              }}
              onRemove={() => {
                onChange(itemIds.filter((item) => item !== id));
              }}
            />
          ))}
        </ol>
      )}
      <AddHouse onAdd={onAdd} />
    </section>
  );
};
