import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';

type KeyboardRoomProps = { readonly children: ReactNode };

const AndroidKeyboardRoom = ({ children }: KeyboardRoomProps) => {
  const room = useRef<ComponentRef<typeof View>>(null);
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', ({ endCoordinates }) => {
      room.current?.measureInWindow((_x, y, _width, height) => {
        setCovered(Math.max(0, y + height - endCoordinates.screenY));
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setCovered(0);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return (
    <View
      ref={room}
      collapsable={false}
      style={[styles.room, { paddingBottom: covered }]}
      testID="keyboard-room"
    >
      {children}
    </View>
  );
};

/**
 * Ends a scroll view above the keyboard, and Android then scrolls the focused field into sight. Android
 * draws the app under the keyboard and ignores `automaticallyAdjustKeyboardInsets`, which does this on
 * iOS. React Native's own KeyboardAvoidingView does not know where a sheet sits on the screen.
 */
export const KeyboardRoom = ({ children }: KeyboardRoomProps) =>
  Platform.OS === 'android' ? <AndroidKeyboardRoom>{children}</AndroidKeyboardRoom> : children;

const styles = StyleSheet.create({ room: { flex: 1 } });
