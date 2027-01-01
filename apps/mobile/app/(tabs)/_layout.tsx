import { fontFamily, typography } from '@uplink/design-tokens';
import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { I18nManager } from 'react-native';
import { useTheme } from '@/lib/theme';
import { StatusBarCover } from '@/ui';

const TabsLayout = () => {
  const { t } = useTranslation();
  const { color } = useTheme();
  const { family, weight } = typography[I18nManager.isRTL ? 'arabic' : 'latin'].caption;
  return (
    <>
      <NativeTabs
        tintColor={color.accent}
        backgroundColor={color.bgRaised}
        indicatorColor={color.accentDeep}
        labelStyle={{ fontFamily: fontFamily[family], fontWeight: weight }}
        minimizeBehavior="onScrollDown"
        // iOS lays out the tab bar in the phone's own direction unless it is told otherwise.
        unstable_nativeProps={{ direction: I18nManager.isRTL ? 'rtl' : 'ltr' }}
        // With four tabs Android hides the names of the ones that are not selected.
        labelVisibilityMode="labeled"
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
          <NativeTabs.Trigger.Label>{t('tabs.home')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="saved">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'heart', selected: 'heart.fill' }}
            md="favorite"
          />
          <NativeTabs.Trigger.Label>{t('tabs.saved')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="submit">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'plus.circle', selected: 'plus.circle.fill' }}
            md="add_circle"
          />
          <NativeTabs.Trigger.Label>{t('tabs.submit')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="settings">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'gearshape', selected: 'gearshape.fill' }}
            md="settings"
          />
          <NativeTabs.Trigger.Label>{t('tabs.settings')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
      <StatusBarCover />
    </>
  );
};

export default TabsLayout;
