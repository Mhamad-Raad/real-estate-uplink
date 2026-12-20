import { useTranslation } from 'react-i18next';
import { APPEARANCES, changeAppearance, useAppearance } from '@/lib/theme';
import { SegmentedControl } from '@/ui';

export const AppearancePicker = () => {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('appearance.label')}
      options={APPEARANCES.map((value) => ({ value, label: t(`appearance.${value}`) }))}
      value={useAppearance()}
      onChange={changeAppearance}
    />
  );
};
