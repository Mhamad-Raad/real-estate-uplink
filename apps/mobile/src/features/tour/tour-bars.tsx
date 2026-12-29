import { minTouchTarget, radius, space } from '@uplink/design-tokens';
import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';
import { AppText, Glass, Icon, IconButton, Skeleton } from '@/ui';
import type { GyroscopeMode } from './tour-state';
import { useFade } from './use-fade';

/** Android reads the room name's live region; iOS needs the new room said out loud. */
const useAnnounced = (roomName: string | null) => {
  useEffect(() => {
    if (Platform.OS === 'ios' && roomName !== null) {
      AccessibilityInfo.announceForAccessibility(roomName);
    }
  }, [roomName]);
};

type TopBarProps = {
  /** The room on screen, or null while it opens. */
  readonly roomName: string | null;
  readonly sceneId: string | null;
  readonly onClose: () => void;
  readonly onInfo: () => void;
};

/** Close, the room on screen (its name changes with a short fade), and the info button. */
export const TourTopBar = ({ roomName, sceneId, onClose, onInfo }: TopBarProps) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const fade = useFade();
  useAnnounced(roomName);
  return (
    <Glass level="clear" hasText style={[styles.top, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <IconButton
          icon="close"
          label={t('actions.close')}
          onPress={onClose}
          surface="none"
          testID="tour-close"
        />
        <View style={styles.title}>
          {roomName === null ? (
            <Skeleton width="50%" height={20} />
          ) : (
            <Animated.View key={sceneId} {...fade}>
              <AppText
                variant="title3"
                numberOfLines={1}
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                testID="tour-room-name"
              >
                {roomName}
              </AppText>
            </Animated.View>
          )}
        </View>
        <IconButton
          icon="info"
          label={t('tour.info')}
          onPress={onInfo}
          surface="none"
          testID="tour-info"
        />
      </View>
    </Glass>
  );
};

type BottomBarProps = {
  readonly isReady: boolean;
  readonly gyroscope: GyroscopeMode;
  readonly onRooms: () => void;
  readonly onGyroscope: () => void;
};

/** The room list and the switch to follow the phone's movement, at the bottom over the room. */
export const TourBottomBar = ({ isReady, gyroscope, onRooms, onGyroscope }: BottomBarProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents={isReady ? 'box-none' : 'none'}
      style={[styles.bottom, { paddingBottom: insets.bottom + space[4] }, !isReady && styles.dim]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tour.roomsTitle')}
        accessibilityState={{ disabled: !isReady }}
        disabled={!isReady}
        onPress={onRooms}
        testID="tour-rooms"
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Glass level="clear" hasText radius={radius.pill} style={styles.pill}>
          <Icon name="rooms" />
          <AppText variant="bodyStrong">{t('tour.rooms')}</AppText>
        </Glass>
      </Pressable>
      {/* On, the switch is a solid accent circle: accent on clear glass is not readable. */}
      <Glass level="clear" hasText radius={radius.pill}>
        <View style={[styles.round, gyroscope === 'on' && { backgroundColor: color.accent }]}>
          <IconButton
            icon="gyroscope"
            label={t('tour.gyroscope')}
            onPress={onGyroscope}
            surface="none"
            tone={gyroscope === 'on' ? 'onAccent' : 'text'}
            isSelected={gyroscope !== 'off'}
            isBusy={gyroscope === 'starting'}
            isDisabled={!isReady}
            testID="tour-gyroscope"
          />
        </View>
      </Glass>
    </View>
  );
};

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, start: 0, end: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[2],
    paddingVertical: space[1],
  },
  title: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: minTouchTarget },
  bottom: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space[5],
  },
  dim: { opacity: 0.5 },
  round: { borderRadius: radius.pill },
  pressed: { opacity: 0.7 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: minTouchTarget,
    paddingHorizontal: space[5],
  },
});
