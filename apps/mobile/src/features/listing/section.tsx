import { space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/ui';

/** A titled part of the house page. */
export const Section = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) => (
  <View style={styles.section}>
    <AppText variant="title2" accessibilityRole="header">
      {title}
    </AppText>
    {children}
  </View>
);

const styles = StyleSheet.create({ section: { gap: space[3] } });
