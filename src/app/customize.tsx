/** Choose which widgets appear on the Home dashboard. */
import { router } from 'expo-router';

import { SwitchRow } from '@/components/forms/SwitchRow';
import { Button, Screen, Section, Text } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useSettings, type DashboardWidget } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const OWNER: readonly DashboardWidget[] = [
  'portfolio_value',
  'cash_flow',
  'yields',
  'debt',
  'value_history',
  'allocation_country',
  'allocation_currency',
  'upcoming',
];
const GENERAL: readonly DashboardWidget[] = ['quick_calculator', 'recent_analyses', 'saved_opportunities', 'goals', 'learn'];

export default function CustomizeScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const hidden = useSettings((s) => s.hiddenWidgets);
  const toggle = useSettings((s) => s.toggleWidget);

  const group = (title: string, widgets: readonly DashboardWidget[]) => (
    <Section title={title}>
      {widgets.map((w) => (
        <SwitchRow key={w} label={t(`widgets.${w}`)} value={!hidden.includes(w)} onChange={() => toggle(w)} testID={`widget-${w}`} />
      ))}
    </Section>
  );

  return (
    <Screen underHeader footer={<Button label={t('common.done')} onPress={() => router.back()} fullWidth />} testID="customize-screen">
      <Text color="textSecondary" style={{ marginBottom: spacing.xl }}>
        {t('widgets.body')}
      </Text>
      {group(t('widgets.owner'), OWNER)}
      {group(t('widgets.general'), GENERAL)}
    </Screen>
  );
}
