import { type ColorToken } from '@uplink/design-tokens';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { I18nManager, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '@/lib/theme';

type SymbolNames = Extract<SymbolViewProps['name'], object>;

const ICONS = {
  back: { ios: 'chevron.left', android: 'arrow_back' },
  bath: { ios: 'shower', android: 'shower' },
  bed: { ios: 'bed.double', android: 'bed' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  call: { ios: 'phone.fill', android: 'call' },
  callBack: { ios: 'phone.arrow.down.left', android: 'phone_callback' },
  chat: { ios: 'message.fill', android: 'chat' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more' },
  close: { ios: 'xmark', android: 'close' },
  copy: { ios: 'doc.on.doc', android: 'content_copy' },
  deed: { ios: 'doc.text', android: 'description' },
  error: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  floors: { ios: 'square.stack.3d.up', android: 'layers' },
  forward: { ios: 'chevron.right', android: 'arrow_forward' },
  furnished: { ios: 'sofa', android: 'chair' },
  gyroscope: { ios: 'gyroscope', android: 'screen_rotation' },
  heart: { ios: 'heart', android: 'favorite' },
  // Android symbols have no filled style, and colour alone is not enough to tell them apart.
  heartFilled: { ios: 'heart.fill', android: 'heart_check' },
  house: { ios: 'house', android: 'home' },
  info: { ios: 'info.circle', android: 'info' },
  land: { ios: 'leaf', android: 'landscape' },
  location: { ios: 'location.fill', android: 'near_me' },
  more: { ios: 'ellipsis.circle', android: 'more_horiz' },
  offline: { ios: 'wifi.slash', android: 'wifi_off' },
  rooms: { ios: 'square.grid.2x2', android: 'grid_view' },
  search: { ios: 'magnifyingglass', android: 'search' },
  size: { ios: 'square.dashed', android: 'square_foot' },
} as const satisfies Record<string, SymbolNames>;

export type IconName = keyof typeof ICONS;

/** Icons that point somewhere, drawn for left-to-right. Neither platform mirrors them for us. */
const DIRECTIONAL: ReadonlySet<IconName> = new Set(['back', 'forward']);

type IconProps = {
  readonly name: IconName;
  readonly size?: number;
  readonly tone?: ColorToken;
};

/** Decorative: the control or text next to it carries the meaning for screen readers. */
export const Icon = ({ name, size = 20, tone = 'text' }: IconProps) => {
  const { color } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Android draws icons as letters. They would grow with the phone's text size and be cut by the box.
  const drawnSize = Platform.OS === 'android' ? size / fontScale : size;
  return (
    <SymbolView
      name={ICONS[name]}
      size={drawnSize}
      tintColor={color[tone]}
      accessible={false}
      style={[
        styles.box,
        { width: size, height: size },
        DIRECTIONAL.has(name) && I18nManager.isRTL && styles.mirrored,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  mirrored: { transform: [{ scaleX: -1 }] },
});
