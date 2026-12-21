import { NativeTabs } from 'expo-router/native-tabs';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

// SF Symbols on iOS, Material Symbols on Android.
const TABS = [
  { name: 'index', label: 'tabs.home', sf: 'house.fill', md: 'home' },
  {
    name: 'subscriptions',
    label: 'tabs.subscriptions',
    sf: 'list.bullet.rectangle.fill',
    md: 'receipt_long',
  },
  { name: 'savings', label: 'tabs.savings', sf: 'chart.line.downtrend.xyaxis', md: 'savings' },
  { name: 'settings', label: 'tabs.settings', sf: 'gearshape.fill', md: 'settings' },
] as const;

/**
 * System tab bar (ADR-014). On iOS no background is set, so iOS 26 renders Liquid Glass and earlier versions their
 * standard translucent bar. Android uses the solid surface token with its native indicator.
 */
export default function AppTabs() {
  const { t } = useTranslation();
  const theme = useTheme();
  const android = Platform.OS === 'android';

  return (
    <NativeTabs
      tintColor={theme.tint}
      backgroundColor={android ? theme.surface : undefined}
      indicatorColor={android ? theme.backgroundSelected : undefined}
      labelVisibilityMode="labeled">
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
