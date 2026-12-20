import { duration, radius, screenPadding, space } from '@uplink/design-tokens';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './app-text';
import { Glass } from './glass';
import { Icon } from './icon';

type ToastMessage = { readonly text: string; readonly tone: 'success' | 'error' };
type ShowToast = (message: ToastMessage) => void;

const VISIBLE_FOR = 4000;
const ToastContext = createContext<ShowToast | null>(null);

export const useToast = (): ShowToast => {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider above it.');
  return show;
};

/** Shows one short message at a time, at the top of the screen. */
export const ToastProvider = ({ children }: { readonly children: ReactNode }) => {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<ToastMessage | null>(null);
  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility(message.text);
    const timer = setTimeout(() => {
      setMessage(null);
    }, VISIBLE_FOR);
    return () => {
      clearTimeout(timer);
    };
  }, [message]);
  return (
    // A copy, so the same text shown twice in a row starts its time again.
    <ToastContext
      value={(next) => {
        setMessage({ ...next });
      }}
    >
      {children}
      {message && (
        <Animated.View
          testID="toast"
          pointerEvents="none"
          entering={FadeInUp.duration(duration.base)}
          exiting={FadeOutUp.duration(duration.fast)}
          style={[styles.place, { top: insets.top + space[2] }]}
        >
          <Glass level="sheet" radius={radius.input} hasText style={styles.toast}>
            <Icon
              name={message.tone === 'success' ? 'check' : 'error'}
              tone={message.tone === 'success' ? 'success' : 'danger'}
            />
            <AppText variant="caption" style={styles.text}>
              {message.text}
            </AppText>
          </Glass>
        </Animated.View>
      )}
    </ToastContext>
  );
};

const styles = StyleSheet.create({
  place: { position: 'absolute', start: screenPadding, end: screenPadding },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4] },
  text: { flex: 1 },
});
