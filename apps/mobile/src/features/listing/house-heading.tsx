import type { ListingDetail } from '@uplink/contracts';
import { pickText } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText } from '@/ui';
import { ListingCode } from './listing-code';

type HouseHeadingProps = Pick<ListingDetail, 'title' | 'area' | 'code' | 'status'>;

/** Title, area and city, the code, and a line when the house is no longer on the market. */
export const HouseHeading = ({ title, area, code, status }: HouseHeadingProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <View style={styles.heading}>
      <AppText variant="title1" accessibilityRole="header">
        {pickText(title, locale)}
      </AppText>
      <AppText tone="text3">
        {[pickText(area.name, locale), pickText(area.cityName, locale)].join(' · ')}
      </AppText>
      <ListingCode code={code} />
      {status !== 'published' && (
        <AppText tone="warning" accessibilityRole="alert" testID="status-note">
          {t(`listing.statusNote.${status}`)}
        </AppText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({ heading: { gap: space[2] } });
