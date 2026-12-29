import { useListing } from '@uplink/api-client';
import { pickText } from '@uplink/contracts';
import { radius, space } from '@uplink/design-tokens';
import { isolateLtr } from '@uplink/i18n';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useLocale } from '@/lib/locale';
import { AppText, Button, Glass, Icon, IconButton, Skeleton } from '@/ui';
import type { TourNote, TourNoteKind } from './use-tour-note';
import { useFade } from './use-fade';

/** How long a short message stays. */
const NOTE_VISIBLE_MS = 4000;

type HotspotCardProps = { readonly title: string; readonly onClose: () => void };

/**
 * A tapped info point. The page only says which point; its words come from the tour the app
 * holds, so they are drawn here in the app's fonts and read by the screen reader.
 */
export const HotspotCard = ({ title, onClose }: HotspotCardProps) => {
  const { t } = useTranslation();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);
  return (
    <Animated.View {...useFade()} style={styles.place} testID="tour-hotspot">
      <Glass level="sheet" hasText radius={radius.card} style={styles.card}>
        <AppText variant="title3" style={styles.text}>
          {title}
        </AppText>
        <IconButton icon="close" label={t('actions.close')} onPress={onClose} />
      </Glass>
    </Animated.View>
  );
};

const NOTE_ICONS = {
  gyroscopeHint: { name: 'gyroscope', tone: 'text' },
  gyroscopeDenied: { name: 'error', tone: 'danger' },
  gyroscopeUnavailable: { name: 'error', tone: 'danger' },
  lowMemory: { name: 'check', tone: 'success' },
} as const satisfies Record<TourNoteKind, ComponentProps<typeof Icon>>;

type NoteProps = { readonly note: TourNote; readonly onHide: () => void };

/**
 * One short message over the tour. Goes by itself, or on a tap. Not one of the app's toasts: those
 * follow the phone's light or dark mode, and the tour is always dark.
 */
export const TourNoteCard = ({ note, onHide }: NoteProps) => {
  const { t } = useTranslation();
  const text = t(`tour.${note.kind}`);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
    const timer = setTimeout(onHide, NOTE_VISIBLE_MS);
    return () => {
      clearTimeout(timer);
    };
    // A new note with the same words starts the time again.
  }, [note, onHide, text]);
  return (
    <Animated.View {...useFade()} style={styles.place}>
      <Pressable accessibilityRole="button" onPress={onHide} testID="tour-note">
        <Glass level="sheet" hasText radius={radius.card} style={styles.card}>
          <Icon {...NOTE_ICONS[note.kind]} />
          <AppText variant="bodyStrong" style={styles.text}>
            {text}
          </AppText>
        </Glass>
      </Pressable>
    </Animated.View>
  );
};

type InfoProps = { readonly code: string; readonly onAsk: () => void };

/** What the info button shows: the house, how the tour works, and a way to ask us. */
export const TourInfo = ({ code, onAsk }: InfoProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const listing = useListing(code);
  return (
    <View style={styles.info}>
      {listing.data ? (
        <View style={styles.house}>
          <AppText variant="title3">{pickText(listing.data.title, locale)}</AppText>
          <AppText variant="monoLabel" tone="text3">
            {isolateLtr(listing.data.code)}
          </AppText>
          {listing.data.isSample && <AppText tone="text2">{t('tour.sample')}</AppText>}
        </View>
      ) : (
        listing.isPending && <Skeleton width="70%" height={24} />
      )}
      {(['tipDrag', 'tipDoor', 'tipPoint'] as const).map((tip) => (
        <AppText key={tip} tone="text2">
          {t(`tour.${tip}`)}
        </AppText>
      ))}
      <Button label={t('tour.ask')} onPress={onAsk} />
    </View>
  );
};

const styles = StyleSheet.create({
  place: { alignSelf: 'stretch' },
  card: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4] },
  text: { flex: 1 },
  info: { gap: space[3] },
  house: { gap: space[1], paddingBottom: space[2] },
});
