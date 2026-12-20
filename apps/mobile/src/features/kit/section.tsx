import { space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/ui';

type SectionProps = { readonly name: string; readonly children: ReactNode };

/** Component names stay in English in every language: they are names from the code. */
export const Section = ({ name, children }: SectionProps) => (
  <View style={styles.section}>
    <AppText variant="monoLabel" language="en" tone="text4" accessibilityRole="header">
      {name}
    </AppText>
    {children}
  </View>
);

const styles = StyleSheet.create({ section: { gap: space[3] } });
