import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { ICONS } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const TABS = [
  { name: 'index', label: 'tabs.home', icon: ICONS.home },
  { name: 'discover', label: 'tabs.discover', icon: ICONS.discover },
  { name: 'analyze', label: 'tabs.analyze', icon: ICONS.analyze },
  { name: 'portfolio', label: 'tabs.portfolio', icon: ICONS.portfolio },
  { name: 'profile', label: 'tabs.profile', icon: ICONS.profile },
] as const;

/** Native tab bar (UITabBar / Material bottom navigation) with five destinations. */
export default function TabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onboarded = useSettings((s) => s.hasCompletedOnboarding);
  if (!onboarded) return <Redirect href="/onboarding" />;

  return (
    <NativeTabs tintColor={colors.accentText} iconColor={colors.textSecondary} indicatorColor={colors.surfaceMuted}>
      {TABS.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.icon.ios} md={tab.icon.android} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
