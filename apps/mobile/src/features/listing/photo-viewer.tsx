import type { Photo } from '@uplink/contracts';
import { screenPadding, space } from '@uplink/design-tokens';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { photoSource } from '@/lib/photo-source';
import { useReduceMotion } from '@/lib/reduce-motion';
import { AlwaysDark, useTheme } from '@/lib/theme';
import { IconButton } from '@/ui';
import { PhotoCounter } from './photo-counter';
import { useStartPosition, useVisibleIndex, VIEWABILITY } from './use-visible-index';

type PhotoViewerProps = {
  readonly photos: readonly Photo[];
  readonly startIndex: number;
  readonly onClose: () => void;
};

const ViewerContent = ({ photos, startIndex, onClose }: PhotoViewerProps) => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { index, onViewableItemsChanged } = useVisibleIndex(startIndex);
  const position = useStartPosition(startIndex);
  return (
    <View
      accessibilityViewIsModal
      accessibilityLabel={t('listing.photos')}
      style={[styles.fill, { backgroundColor: color.bg }]}
      testID="photo-viewer"
    >
      <FlatList
        {...position}
        testID="photo-viewer-list"
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={startIndex}
        getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
        keyExtractor={({ id }) => id}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        windowSize={3}
        initialNumToRender={1}
        renderItem={({ item }) => (
          <Image
            source={photoSource(item)}
            {...(item.placeholder !== null && { placeholder: { thumbhash: item.placeholder } })}
            contentFit="contain"
            accessible={false}
            style={{ width, height }}
          />
        )}
      />
      <View style={[styles.bar, { top: insets.top + space[2] }]}>
        <PhotoCounter index={index} total={photos.length} />
        <IconButton
          icon="close"
          label={t('actions.close')}
          surface="glass"
          onPress={onClose}
          testID="photo-viewer-close"
        />
      </View>
    </View>
  );
};

/** The photos full screen and always dark (DESIGN), one at a time, swiped like the hero. */
export const PhotoViewer = ({
  isOpen,
  ...props
}: PhotoViewerProps & { readonly isOpen: boolean }) => {
  const isStill = useReduceMotion();
  const [isShown, setIsShown] = useState(false);
  const close = () => {
    setIsShown(false);
    props.onClose();
  };
  return (
    <Modal
      visible={isOpen}
      testID="photo-viewer-modal"
      animationType={isStill ? 'none' : 'fade'}
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
      onShow={() => {
        setIsShown(true);
      }}
    >
      <AlwaysDark>
        {/* The photos are always dark, so the status bar is light in both modes. iOS keeps the
            style from before the viewer unless it changes after the viewer is up. */}
        {(Platform.OS === 'android' || isShown) && <StatusBar style="light" />}
        <ViewerContent {...props} onClose={close} />
      </AlwaysDark>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    position: 'absolute',
    start: screenPadding,
    end: screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
