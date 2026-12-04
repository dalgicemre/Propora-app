import { View } from 'react-native';

import { Badge, Card, MetricGrid, MetricTile, Text } from '@/components/ui';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import type { DataQuality, PriceKind, Provenance, QualityField } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

/** How complete and how well-sourced the inputs are, with every tagged field listed. */
export function DataQualityCard({
  quality,
  provenance,
  priceKind,
}: {
  readonly quality: DataQuality;
  readonly provenance: Partial<Record<QualityField, Provenance>>;
  readonly priceKind: PriceKind;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  return (
    <Card>
      <MetricGrid>
        <MetricTile label={t('quality.completeness')} value={fmt.percent(quality.completeness, 0)} />
        <MetricTile label={t('quality.reliability')} value={fmt.percent(quality.reliability, 0)} />
      </MetricGrid>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.lg }}>
        <Badge label={t(`priceKind.${priceKind}`)} tone={priceKind === 'transaction' || priceKind === 'agreed' ? 'positive' : 'neutral'} />
        {quality.provided.map((field) => {
          const p = provenance[field] ?? 'estimate';
          return (
            <Badge
              key={field}
              label={`${t(`quality.field.${field}`)} · ${t(`provenance.${p}`)}`}
              tone={p === 'confirmed' ? 'positive' : p === 'assumption' ? 'warning' : 'neutral'}
            />
          );
        })}
      </View>
      <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.md }}>
        {quality.missing.length
          ? t('quality.missing', { fields: quality.missing.map((f) => t(`quality.field.${f}`)).join(', ') })
          : t('quality.allProvided')}
      </Text>
      <Text variant="caption" color="textTertiary" style={{ marginTop: spacing.sm }}>
        {t('quality.explanation')}
      </Text>
    </Card>
  );
}
