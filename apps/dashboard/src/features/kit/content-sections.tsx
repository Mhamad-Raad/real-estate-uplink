'use client';

import { formatMoney, isolateLtr, type Locale } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  LogoGridLoader,
  OverlayClose,
  Sheet,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/ui';
import { sampleHouses, type SampleHouse } from './samples';
import { Section } from './section';

const STATUS_TONE = { new: 'success', reserved: 'warning', sold: 'neutral' } as const;

const HouseTable = ({
  houses,
  locale,
}: {
  readonly houses: SampleHouse[];
  readonly locale: Locale;
}) => {
  const { t } = useTranslation();
  return (
    <Table label={t('dashboard.nav.houses')}>
      <TableHead>
        <TableRow>
          <TableHeader>{t('dashboard.table.code')}</TableHeader>
          <TableHeader>{t('dashboard.table.house')}</TableHeader>
          <TableHeader>{t('dashboard.table.area')}</TableHeader>
          <TableHeader>{t('dashboard.table.status')}</TableHeader>
          <TableHeader className="text-end">{t('dashboard.table.price')}</TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {houses.map((house) => (
          <TableRow key={house.code}>
            <TableCell className="font-mono text-caption whitespace-nowrap text-text-3">
              {isolateLtr(house.code)}
            </TableCell>
            <TableCell className="min-w-48">{house.title}</TableCell>
            <TableCell className="whitespace-nowrap text-text-3">{house.area}</TableCell>
            <TableCell>
              <Badge tone={STATUS_TONE[house.status]}>{t(`status.${house.status}`)}</Badge>
            </TableCell>
            <TableCell className="text-end font-mono whitespace-nowrap text-accent">
              {formatMoney(house.price, locale)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const Overlays = () => {
  const { t } = useTranslation();
  return (
    <Section name="Dialog, Sheet">
      <div className="flex flex-wrap gap-3">
        <Dialog
          title={t('dashboard.form.published')}
          description={t('states.sentBody')}
          trigger={<Button variant="secondary">Dialog</Button>}
        >
          <div className="flex justify-end gap-2">
            <OverlayClose asChild>
              <Button variant="ghost">{t('actions.cancel')}</Button>
            </OverlayClose>
            <OverlayClose asChild>
              <Button>{t('actions.save')}</Button>
            </OverlayClose>
          </div>
        </Dialog>
        <Sheet
          title={t('dashboard.form.title')}
          trigger={<Button variant="secondary">Sheet</Button>}
        >
          <p className="text-body text-text-3">{t('dashboard.form.titleHint')}</p>
        </Sheet>
      </div>
    </Section>
  );
};

export const ContentSections = ({ locale }: { readonly locale: Locale }) => {
  const { t } = useTranslation();
  return (
    <>
      <Section name="Table">
        <HouseTable houses={sampleHouses(locale)} locale={locale} />
      </Section>
      <Overlays />
      <Section name="Skeleton, LogoGridLoader">
        <div className="flex items-center gap-4 rounded-card border border-line bg-surface p-4">
          <Skeleton className="size-16 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
          </div>
          <LogoGridLoader label={t('states.loading')} />
        </div>
      </Section>
      <Section name="EmptyState, ErrorState">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-card border border-line bg-surface">
            <EmptyState />
          </div>
          <div className="rounded-card border border-line bg-surface">
            <ErrorState onRetry={() => undefined} />
          </div>
        </div>
      </Section>
    </>
  );
};
