import { radius, screenPadding, space, type Theme } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText } from './app-text';

const isIos = Platform.OS === 'ios';

/** Screen options that turn a route into a sheet. iOS 26 draws it in Liquid Glass by itself. */
export const sheetOptions = ({ glass }: Theme) => ({
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.5, 0.92],
  sheetCornerRadius: radius.sheet,
  sheetGrabberVisible: true,
  contentStyle: { backgroundColor: isIos ? 'transparent' : glass.sheet.tint },
});

type SheetProps = { readonly title: string; readonly children: ReactNode };

export const Sheet = ({ title, children }: SheetProps) => {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + space[6] }]}>
      {/* Only iOS draws a grabber itself. */}
      {!isIos && <View style={styles.grabber} />}
      <AppText variant="title2" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  sheet: {
    gap: space[5],
    paddingTop: isIos ? space[8] : space[3],
    paddingHorizontal: screenPadding,
  },
  grabber: {
    alignSelf: 'center',
    width: space[10],
    height: space[1],
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
  },
}));
