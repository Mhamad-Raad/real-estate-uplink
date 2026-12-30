'use client';

import { useStaffAreas } from '@uplink/api-client';
import { isolateLtr } from '@uplink/i18n';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { Button, buttonStyles, EmptyState, toast } from '@/ui';
import { houseHref } from '../editor-tabs';
import { RefusedNote } from '../editor/form/editor-form';
import { DetailsFields } from '../editor/tabs/details-tab';
import { LocationFields } from '../editor/tabs/location-tab';
import { PricesFields } from '../editor/tabs/prices-tab';
import { TranslationsFields } from '../editor/tabs/translations-tab';
import { mapStart } from './map-start';
import { useNewHouse } from './use-new-house';

type NewHouse = ReturnType<typeof useNewHouse>;

const LocationPart = ({ house }: { readonly house: NewHouse }) => {
  const areas = useStaffAreas();
  const areaId = useWatch({ control: house.details.control, name: 'areaId' });
  // The map only takes its start when it opens, so another area opens it again there.
  return (
    <LocationFields
      key={`${areaId}:${String(areas.isSuccess)}`}
      form={house.location}
      start={mapStart(areas.data ?? [], areaId)}
    />
  );
};

/** Why the house was not added, when its fields do not say. */
const Trouble = ({
  house,
  onStartOver,
}: {
  readonly house: NewHouse;
  readonly onStartOver: () => void;
}) => {
  const { t } = useTranslation();
  if (house.trouble === null && !house.hasErrors) return null;
  if (house.trouble === 'refused' && house.reasons.length > 0) {
    return <RefusedNote reasons={house.reasons} />;
  }
  const words = () => {
    switch (house.trouble) {
      case null:
        return t('dashboardHouses.save.invalid');
      case 'forbidden':
        return t('dashboardHouses.new.readOnly');
      case 'refused':
      case 'failed':
        return t('dashboardHouses.new.failed');
      case 'unknown':
      case 'checkFirst':
        return t(`dashboardHouses.new.${house.trouble}`);
    }
  };
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-body text-danger">
      <p>{words()}</p>
      {house.trouble === 'checkFirst' && (
        <div className="flex flex-wrap gap-3">
          <a
            href="/houses"
            target="_blank"
            rel="noreferrer"
            className={buttonStyles({ variant: 'secondary' })}
          >
            {t('dashboardHouses.new.openHouses')}
          </a>
          <Button variant="secondary" isLoading={house.isSaving} onClick={onStartOver}>
            {t('dashboardHouses.new.notThere')}
          </Button>
        </div>
      )}
    </div>
  );
};

const Fields = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const house = useNewHouse(({ code }) => {
    toast.success(t('dashboardHouses.new.added', { code: isolateLtr(code) }));
    // Whoever left while it was on its way is somewhere else now, and stays there.
    if (isHere.current) router.push(houseHref(code));
  });
  const mayBeAdded = house.isLocked || house.isSaving;
  useLeaveGuard(
    house.isDirty && !house.isAdded,
    mayBeAdded ? t('dashboardHouses.new.leaveUnknown') : undefined,
  );
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      tabIndex={-1}
      noValidate
      aria-label={t('dashboardHouses.new.title')}
      onSubmit={(event) => {
        event.preventDefault();
        void house.submit();
      }}
      className="flex flex-col gap-6 outline-none"
    >
      <p className="text-body text-text-2">{t('dashboardHouses.new.hint')}</p>
      {/* What is typed while the house is on its way would be lost: it opens in the editor next. */}
      <fieldset
        disabled={house.isLocked}
        inert={house.isSaving || house.isAdded || house.isLocked}
        className="flex min-w-0 flex-col gap-6"
      >
        <DetailsFields form={house.details} showsOwner />
        <PricesFields form={house.prices} />
        <LocationPart house={house} />
        <TranslationsFields form={house.translations} />
      </fieldset>
      <Trouble
        house={house}
        onStartOver={() => {
          house.startOver();
          // The pressed button goes away, and keyboard focus would go with it.
          form.current?.focus({ preventScroll: true });
        }}
      />
      {(!house.isLocked || house.mayTryAgain) && (
        <div className="border-t border-line pt-4">
          <Button type="submit" isLoading={house.isSaving || house.isAdded}>
            {t(house.isLocked ? 'actions.retry' : 'dashboardHouses.new.save')}
          </Button>
        </div>
      )}
    </form>
  );
};

/** Adds a house as a draft: the same fields as the editor's tabs, on one page. */
export const NewHouseForm = () => {
  const { t } = useTranslation();
  return useCan('editHouses') ? (
    <Fields />
  ) : (
    <EmptyState title={t('dashboardHouses.new.title')} body={t('dashboardHouses.new.readOnly')} />
  );
};
