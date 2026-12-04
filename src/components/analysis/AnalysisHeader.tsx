import { View } from 'react-native';

import { Badge, Text } from '@/components/ui';
import { countryName, flag } from '@/domain/reference';
import type { PropertyType } from '@/domain/types';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import type { PriceKind } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

export function AnalysisHeader({
  name,
  propertyType,
  country,
  city,
  priceKind,
  isSample,
  unsaved,
}: {
  readonly name: string;
  readonly propertyType: PropertyType;
  readonly country?: string;
  readonly city?: string;
  readonly priceKind: PriceKind;
  readonly isSample?: boolean;
  readonly unsaved?: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { spacing } = useTheme();
  const location = [city, country ? `${flag(country)} ${countryName(country, locale)}` : undefined].filter(Boolean).join(' · ');
  return (
    <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
      <Text variant="title1" accessibilityRole="header">
        {name || t('analyzer.newTitle')}
      </Text>
      <Text variant="callout" color="textSecondary">
        {[t(`propertyType.${propertyType}`), location].filter(Boolean).join(' · ')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        <Badge label={t(`priceKind.${priceKind}`)} tone={priceKind === 'asking' ? 'warning' : 'neutral'} />
        {isSample ? <Badge label={t('common.sample')} tone="info" /> : null}
        {unsaved ? <Badge label={t('results.unsaved')} tone="accent" /> : null}
      </View>
    </View>
  );
}
