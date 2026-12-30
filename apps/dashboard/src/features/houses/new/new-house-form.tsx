'use client';

import { useStaffAreas } from '@uplink/api-client';
import { isolateLtr } from '@uplink/i18n';
import { useRouter } from 'next/navigation';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { Button, EmptyState, toast } from '@/ui';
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
const Trouble = ({ house }: { readonly house: NewHouse }) => {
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
      case 'unsaved':
      case 'changed':
        return t(`dashboardHouses.new.${house.trouble}`);
    }
  };
  return (
    <p role="alert" className="text-body text-danger">
      {words()}
    </p>
  );
};

const Fields = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const house = useNewHouse(({ code }) => {
    toast.success(t('dashboardHouses.new.added', { code: isolateLtr(code) }));
    router.push(houseHref(code));
  });
  useLeaveGuard(house.isDirty && !house.isAdded);
  return (
    <form
      noValidate
      aria-label={t('dashboardHouses.new.title')}
      onSubmit={(event) => {
        event.preventDefault();
        void house.submit();
      }}
      className="flex flex-col gap-6"
    >
      <p className="text-body text-text-2">{t('dashboardHouses.new.hint')}</p>
      {/* What is typed while the house is on its way would be lost: it opens in the editor next. */}
      <div inert={house.isSaving || house.isAdded} className="flex flex-col gap-6">
        <DetailsFields form={house.details} showsOwner />
        <PricesFields form={house.prices} />
        <LocationPart house={house} />
        <TranslationsFields form={house.translations} />
      </div>
      <Trouble house={house} />
      <div className="border-t border-line pt-4">
        <Button type="submit" isLoading={house.isSaving || house.isAdded}>
          {t('dashboardHouses.new.save')}
        </Button>
      </div>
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
