import { radius, space } from '@uplink/design-tokens';
import { formatNumber } from '@uplink/i18n';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText, Button, IconButton, useToast } from '@/ui';
import type { DraftPhoto } from '../draft';
import { addPhotos, discardPhotoFiles, PHOTO_LIMIT, photoIdentity, pickPhotos } from '../photos';

const THUMB = 96;

type PhotoPickerProps = {
  readonly photos: readonly DraftPhoto[];
  readonly onChange: (photos: readonly DraftPhoto[]) => void;
};

/** Up to ten photos from the phone, shown small, each with a way to take it out again. */
export const PhotoPicker = ({ photos, onChange }: PhotoPickerProps) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const toast = useToast();
  const [isPicking, setIsPicking] = useState(false);
  const room = PHOTO_LIMIT - photos.length;
  const limit = { limit: formatNumber(PHOTO_LIMIT) };

  const add = async () => {
    setIsPicking(true);
    try {
      const picked = await pickPhotos(room);
      if (picked === null) return;
      const next = addPhotos(photos, picked);
      discardPhotoFiles(next.dropped);
      onChange(next.photos);
      if (next.isTrimmed) toast({ text: t('submit.fields.photosTrimmed', limit), tone: 'error' });
    } catch {
      toast({ text: t('submit.fields.photosFailed'), tone: 'error' });
    } finally {
      setIsPicking(false);
    }
  };

  return (
    <View style={styles.picker}>
      <AppText variant="caption" tone="text3">
        {t('submit.fields.photos')}
      </AppText>
      {photos.length > 0 && (
        <View style={styles.grid}>
          {photos.map((photo, index) => (
            <View key={photoIdentity(photo)} style={styles.thumb}>
              <Image
                source={{ uri: photo.uri, width: photo.width, height: photo.height }}
                contentFit="cover"
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('submit.fields.photo', { index: formatNumber(index + 1) })}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.remove}>
                <IconButton
                  icon="close"
                  surface="glass"
                  label={t('submit.fields.removePhoto', { index: formatNumber(index + 1) })}
                  testID={`submit-photo-remove-${index + 1}`}
                  onPress={() => {
                    discardPhotoFiles([photo]);
                    onChange(
                      photos.filter((other) => photoIdentity(other) !== photoIdentity(photo)),
                    );
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      <Button
        variant="secondary"
        label={t('submit.fields.addPhotos')}
        isLoading={isPicking}
        isDisabled={room <= 0}
        onPress={() => void add()}
      />
      <AppText variant="caption" tone="text3" accessibilityLiveRegion="polite">
        {room <= 0
          ? t('submit.fields.photosFull', limit)
          : t('submit.fields.photoCount', { ...limit, chosen: formatNumber(photos.length) })}
      </AppText>
      <AppText variant="caption" tone="text3">
        {t('submit.fields.photosHint', limit)}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  picker: { gap: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.chip,
    overflow: 'hidden',
    backgroundColor: color.surface2,
  },
  remove: { position: 'absolute', top: space[1], end: space[1] },
}));
