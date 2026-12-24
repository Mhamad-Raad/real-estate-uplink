'use client';

import {
  dealOf,
  pickText,
  type Locale,
  type StaffArea,
  type StaffListing,
} from '@uplink/contracts';
import { formatDate, formatMoney, isolateLtr } from '@uplink/i18n';
import { ImageOff } from 'lucide-react';
import Link from 'next/link';
import type { TFunction } from 'i18next';
import { focusRing, HousePhoto } from '@/ui';
import { houseHref } from '../editor-tabs';
import { StatusBadge } from '../shared/status-badge';
import { placeLabel } from './area-options';
import { RowActions } from './row-actions';
import { houseColumn } from './table-features';

type ColumnContext = {
  readonly t: TFunction;
  readonly locale: Locale;
  readonly areas: ReadonlyMap<string, StaffArea>;
};

const priceText = ({ price }: StaffListing, { t, locale }: ColumnContext) => {
  const amount = formatMoney({ amount: price.ours, currency: price.currency }, locale);
  if (price.terms.kind !== 'rent') return amount;
  return t(price.terms.period === 'monthly' ? 'price.perMonth' : 'price.perYear', { amount });
};

const Thumbnail = ({ listing }: { readonly listing: StaffListing }) => {
  const [photo] = listing.photos;
  if (photo === undefined) {
    return (
      <span className="flex size-10 items-center justify-center rounded-chip bg-surface-2 text-text-4">
        <ImageOff aria-hidden className="size-4" />
      </span>
    );
  }
  // The code and title sit next to it, so the photo itself needs no words.
  return <HousePhoto photo={photo} alt="" sizes="40px" className="size-10 rounded-chip" />;
};

/** The table's columns. Built per language, since headers and cells hold words. */
export const houseColumns = (context: ColumnContext) => {
  const { t, locale, areas } = context;
  return houseColumn.columns([
    houseColumn.display({
      id: 'photo',
      header: () => <span className="sr-only">{t('dashboardHousesTable.columns.photo')}</span>,
      cell: ({ row }) => <Thumbnail listing={row.original} />,
    }),
    houseColumn.accessor('code', {
      header: () => t('dashboardHousesTable.columns.code'),
      meta: { label: t('dashboardHousesTable.columns.code') },
      sortDescFirst: false,
      cell: ({ row }) => (
        <Link
          href={houseHref(row.original.code)}
          className={`inline-flex min-h-11 items-center font-mono whitespace-nowrap text-accent underline-offset-4 hover:underline ${focusRing}`}
        >
          {isolateLtr(row.original.code)}
        </Link>
      ),
    }),
    houseColumn.display({
      id: 'title',
      header: () => t('dashboardHousesTable.columns.title'),
      cell: ({ row }) => (
        <span className="block max-w-64 truncate text-text">
          {pickText(row.original.title, locale)}
        </span>
      ),
    }),
    houseColumn.display({
      id: 'place',
      header: () => t('dashboardHousesTable.columns.place'),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-text-2">
          {placeLabel(row.original.areaId, areas, locale, (area, city) =>
            t('dashboardHousesTable.place', { area, city }),
          )}
        </span>
      ),
    }),
    houseColumn.display({
      id: 'type',
      header: () => t('dashboardHousesTable.columns.type'),
      cell: ({ row }) => (
        <span className="whitespace-nowrap">{t(`types.${row.original.propertyType}`)}</span>
      ),
    }),
    houseColumn.display({
      id: 'deal',
      header: () => t('dashboardHousesTable.columns.deal'),
      cell: ({ row }) => (
        <span className="flex flex-col whitespace-nowrap">
          {t(`dashboardHousesTable.deal.${dealOf(row.original.price.terms)}`)}
          {row.original.price.terms.kind === 'installments' && (
            <span className="text-caption text-text-3">
              {t('dashboardHousesTable.deal.installments')}
            </span>
          )}
        </span>
      ),
    }),
    houseColumn.accessor('priceUsdCents', {
      id: 'price',
      header: () => t('dashboardHousesTable.columns.price'),
      meta: { align: 'end', label: t('dashboardHousesTable.columns.price') },
      sortDescFirst: false,
      cell: ({ row }) => (
        <span className="font-mono whitespace-nowrap tabular-nums">
          {priceText(row.original, context)}
        </span>
      ),
    }),
    houseColumn.accessor('status', {
      enableSorting: false,
      header: () => t('dashboardHousesTable.columns.status'),
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    }),
    houseColumn.accessor('updatedAt', {
      id: 'updated',
      header: () => t('dashboardHousesTable.columns.updated'),
      meta: { label: t('dashboardHousesTable.columns.updated') },
      sortDescFirst: true,
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-text-2">
          {formatDate(new Date(row.original.updatedAt), locale)}
        </span>
      ),
    }),
    houseColumn.display({
      id: 'actions',
      header: () => <span className="sr-only">{t('dashboardHousesTable.columns.actions')}</span>,
      cell: ({ row }) => <RowActions code={row.original.code} />,
    }),
  ]);
};
