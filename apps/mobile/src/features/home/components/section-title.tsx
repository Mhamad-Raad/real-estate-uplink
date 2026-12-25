import { pickText, type Home } from '@uplink/contracts';
import { space } from '@uplink/design-tokens';
import { StyleSheet } from 'react-native';
import { useLocale } from '@/lib/locale';
import { AppText } from '@/ui';

type SectionTitleProps = { readonly section: Home['sections'][number] };

export const SectionTitle = ({ section }: SectionTitleProps) => {
  const locale = useLocale();
  return (
    <AppText variant="title2" accessibilityRole="header" style={styles.title}>
      {pickText(section.title, locale)}
    </AppText>
  );
};

const styles = StyleSheet.create({ title: { paddingTop: space[6], paddingBottom: space[3] } });
