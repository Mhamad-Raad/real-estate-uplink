import { screenPadding, space } from '@uplink/design-tokens';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/lib/theme';
import { AppText, EmptyState, OfflineBanner } from '@/ui';
import { SavedRow } from '../saved-row';
import { useSaved } from '../saved-store';

/** Two columns once there is room for them, as on a tablet. */
const TWO_COLUMNS_FROM = 700;

/** The houses saved on this phone, newest first. */
export const SavedScreen = () => {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { houses, remove } = useSaved();
  const columns = width >= TWO_COLUMNS_FROM ? 2 : 1;
  const top = Platform.OS === 'ios' ? 0 : insets.top;
  return (
    <FlatList
      key={columns}
      data={houses}
      numColumns={columns}
      keyExtractor={({ code }) => code}
      style={styles.list}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingTop: top + space[6] }]}
      {...(columns > 1 && { columnWrapperStyle: styles.columns })}
      ListHeaderComponent={
        <View style={styles.header}>
          <AppText variant="title1" accessibilityRole="header">
            {t('tabs.saved')}
          </AppText>
          <OfflineBanner />
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          title={t('saved.emptyTitle')}
          body={t('saved.emptyBody')}
          action={{
            label: t('saved.browse'),
            onPress: () => {
              router.navigate('/');
            },
          }}
        />
      }
      renderItem={({ item }) => (
        <View style={styles.cell}>
          <SavedRow
            code={item.code}
            onOpen={(code) => {
              router.push({ pathname: '/house/[code]', params: { code } });
            }}
            onRemove={remove}
          />
        </View>
      )}
      testID="saved-list"
    />
  );
};

const useStyles = createStyles(({ color }) => ({
  list: { flex: 1, backgroundColor: color.bg },
  content: { gap: space[4], paddingHorizontal: screenPadding, paddingBottom: space[10] },
  header: { gap: space[4] },
  columns: { gap: space[4] },
  cell: { flex: 1 },
}));
