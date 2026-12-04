import { View } from 'react-native';

import { Card, Icon, Text, type IconName } from '@/components/ui';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import type { Decimal, RiskCode, RiskFlag, RiskSeverity } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

const ICON: Record<RiskSeverity, IconName> = { high: 'error', warning: 'warning', info: 'info' };

type ValueKind = 'money' | 'multiple' | 'percent' | 'years';
const VALUE_KIND: Partial<Record<RiskCode, ValueKind>> = {
  negative_cash_flow: 'money',
  negative_exit_equity: 'money',
  dscr_below_one: 'multiple',
  dscr_thin: 'multiple',
  high_ltv: 'percent',
  high_break_even_occupancy: 'percent',
  high_vacancy_assumption: 'percent',
  low_data_completeness: 'percent',
  long_payback: 'years',
};

/**
 * Plain-language warnings from documented thresholds (src/lib/finance/risk.ts).
 * Each flag shows its severity as an icon AND a word, never colour alone.
 */
export function RiskFlagList({ flags, currency }: { readonly flags: readonly RiskFlag[]; readonly currency: string }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();

  const format = (code: RiskCode, d: Decimal | undefined) => {
    if (!d) return '';
    switch (VALUE_KIND[code]) {
      case 'money':
        return fmt.money(code === 'negative_cash_flow' ? d.abs() : d, currency, { wholeUnits: true });
      case 'multiple':
        return fmt.multiple(d);
      case 'percent':
        return fmt.percent(d, 0);
      case 'years':
        return fmt.number(d, 1);
      default:
        return fmt.number(d, 2);
    }
  };

  if (flags.length === 0) {
    return (
      <Card tone="muted">
        <Text variant="footnote" color="textSecondary">
          {t('risk.none')}
        </Text>
      </Card>
    );
  }

  const severityColor = { high: colors.negative, warning: colors.warning, info: colors.info } as const;
  return (
    <Card padded={false}>
      {flags.map((f, i) => (
        <View
          key={f.code}
          accessible
          testID={`risk-${f.code}`}
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            padding: spacing.lg,
            borderTopWidth: i === 0 ? 0 : 1,
            borderTopColor: colors.border,
          }}
        >
          <Icon name={ICON[f.severity]} size={18} color={severityColor[f.severity]} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" style={{ color: severityColor[f.severity] }}>
              {t(`risk.severity.${f.severity}`)}
            </Text>
            <Text variant="headline">{t(`risk.${f.code}.title`)}</Text>
            <Text variant="footnote" color="textSecondary">
              {t(`risk.${f.code}.body`, { value: format(f.code, f.value), threshold: format(f.code, f.threshold) })}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}
