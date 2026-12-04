/**
 * Web tab layout. Native tabs have no system tab bar on web, so the web build
 * uses Expo Router's headless tabs with a bottom bar that matches the app's
 * design. iOS and Android keep the native tab bar in _layout.tsx.
 */
import { Redirect } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, type IconName } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const TABS = [
  { name: 'index', href: '/', label: 'tabs.home', icon: 'home' },
  { name: 'discover', href: '/discover', label: 'tabs.discover', icon: 'discover' },
  { name: 'analyze', href: '/analyze', label: 'tabs.analyze', icon: 'analyze' },
  { name: 'portfolio', href: '/portfolio', label: 'tabs.portfolio', icon: 'portfolio' },
  { name: 'profile', href: '/profile', label: 'tabs.profile', icon: 'profile' },
] as const;

type TabButtonProps = TabTriggerSlotProps & { readonly icon: IconName; readonly label: string };

// The trigger's ref is not needed: the tab bar never measures or focuses buttons by hand.
function TabButton({ icon, label, isFocused, ref: _ref, ...props }: TabButtonProps) {
  const { colors, spacing } = useTheme();
  const color = isFocused ? colors.accentText : colors.textSecondary;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xxs, paddingVertical: spacing.sm, minHeight: 52 }}
    >
      <Icon name={icon} size={22} color={color} />
      <Text variant="caption" style={{ color }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function WebTabLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const onboarded = useSettings((s) => s.hasCompletedOnboarding);
  if (!onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs style={{ flex: 1, backgroundColor: colors.background }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom,
        }}
      >
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
            <TabButton icon={tab.icon} label={t(tab.label)} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}
