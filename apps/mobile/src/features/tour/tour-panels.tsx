import type { Tour } from '@uplink/contracts';
import { minTouchTarget, radius, screenPadding, space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '@/lib/reduce-motion';
import { createStyles } from '@/lib/theme';
import { AppText, Glass, Icon, IconButton } from '@/ui';

type PanelProps = {
  readonly title: string;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly testID: string;
  readonly children: ReactNode;
};

/** A glass sheet from the bottom over the tour. A tap outside or the back button closes it. */
export const TourPanel = ({ title, isOpen, onClose, testID, children }: PanelProps) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={isOpen}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.screen}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('actions.close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <Glass level="sheet" hasText radius={radius.sheet} style={styles.sheet}>
          <View
            testID={testID}
            accessibilityViewIsModal
            style={[styles.content, { paddingBottom: insets.bottom + space[5] }]}
          >
            <View style={styles.header}>
              <AppText variant="title2" accessibilityRole="header" style={styles.title}>
                {title}
              </AppText>
              <IconButton
                icon="close"
                label={t('actions.close')}
                onPress={onClose}
                testID={`${testID}-close`}
              />
            </View>
            {children}
          </View>
        </Glass>
      </View>
    </Modal>
  );
};

type RoomListProps = {
  readonly tour: Tour;
  readonly sceneId: string | null;
  readonly onPick: (sceneId: string) => void;
};

/** Every room of the tour; the one on screen is marked. */
export const RoomList = ({ tour, sceneId, onPick }: RoomListProps) => {
  const { t } = useTranslation();
  const rowStyles = useRowStyles();
  return (
    <FlatList
      data={tour.scenes}
      keyExtractor={({ id }) => id}
      style={styles.list}
      renderItem={({ item }) => {
        const isHere = item.id === sceneId;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isHere }}
            accessibilityHint={isHere ? t('tour.currentRoom') : undefined}
            onPress={() => {
              onPick(item.id);
            }}
            testID={`tour-room-${item.id}`}
            style={({ pressed }) => [
              rowStyles.row,
              isHere && rowStyles.here,
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="bodyStrong" numberOfLines={2} style={styles.name}>
              {item.name}
            </AppText>
            {isHere && (
              <View style={styles.here}>
                <AppText variant="caption" tone="text2">
                  {t('tour.currentRoom')}
                </AppText>
                <Icon name="check" tone="success" />
              </View>
            )}
          </Pressable>
        );
      }}
    />
  );
};

const useRowStyles = createStyles(({ color }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: minTouchTarget + space[3],
    paddingHorizontal: space[4],
    borderRadius: radius.input,
  },
  here: { backgroundColor: color.surface2 },
}));

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderBottomStartRadius: 0, borderBottomEndRadius: 0, maxHeight: '80%' },
  content: {
    flexShrink: 1,
    gap: space[4],
    paddingTop: space[5],
    paddingHorizontal: screenPadding,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  title: { flex: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  name: { flex: 1 },
  here: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  pressed: { opacity: 0.7 },
});
