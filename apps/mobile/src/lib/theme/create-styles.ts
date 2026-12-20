import { themes, type Theme } from '@uplink/design-tokens';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useScheme } from './use-theme';

/** Like StyleSheet.create, for styles with colors. Both modes are built once, at the start. */
export const createStyles = <Styles extends Record<string, ViewStyle | TextStyle | ImageStyle>>(
  build: (theme: Theme) => Styles,
) => {
  const styles = {
    dark: StyleSheet.create(build(themes.dark)),
    light: StyleSheet.create(build(themes.light)),
  };
  return () => styles[useScheme()];
};
