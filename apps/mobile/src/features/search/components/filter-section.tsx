import { space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/ui';

type FilterSectionProps = { readonly title: string; readonly children: ReactNode };

/** One labelled group in the filters sheet. */
export const FilterSection = ({ title, children }: FilterSectionProps) => (
  <View style={styles.section}>
    <AppText variant="bodyStrong" accessibilityRole="header">
      {title}
    </AppText>
    {children}
  </View>
);

const styles = StyleSheet.create({ section: { gap: space[3] } });
