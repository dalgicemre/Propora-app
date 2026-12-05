import { NativeTabs } from 'expo-router/native-tabs';

import { ICONS } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

const TABS = [
  { name: 'index', label: 'tabs.discover', icon: ICONS.discover },
  { name: 'shortlist', label: 'tabs.shortlist', icon: ICONS.bookmark },
  { name: 'analyze', label: 'tabs.tools', icon: ICONS.calculator },
  { name: 'profile', label: 'tabs.profile', icon: ICONS.profile },
] as const;

/**
 * Native tab bar (UITabBar / Material bottom navigation). Finding a home comes
 * first: Keşfet, then Kısa listem with the comparison report; the financial
 * tools (analysis, mortgage, portfolio, overview) wait under Araçlar. The app
 * opens on Keşfet: no questionnaire stands in front of the search.
 */
export default function TabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();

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
