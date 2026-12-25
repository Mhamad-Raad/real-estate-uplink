import { space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/ui';

type FieldGroupProps = {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
  readonly children: ReactNode;
};

/** A label, the controls under it, a hint and the problem the form found, if any. */
export const FieldGroup = ({ label, hint, error, children }: FieldGroupProps) => (
  <View style={styles.group}>
    <AppText variant="caption" tone="text3">
      {label}
    </AppText>
    {children}
    {hint !== undefined && (
      <AppText variant="caption" tone="text3">
        {hint}
      </AppText>
    )}
    {error !== undefined && (
      <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
        {error}
      </AppText>
    )}
  </View>
);

const styles = StyleSheet.create({ group: { gap: space[2] } });
