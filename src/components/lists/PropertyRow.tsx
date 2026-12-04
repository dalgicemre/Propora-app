import { router } from 'expo-router';
import { View } from 'react-native';

import { Badge, ListRow, Text } from '@/components/ui';
import type { PropertyPosition } from '@/domain/portfolio';
import { flag } from '@/domain/reference';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';

export function PropertyRow({ position, divider = true }: { readonly position: PropertyPosition; readonly divider?: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const p = position.property;
  const location = [p.neighborhood, p.city].filter(Boolean).join(', ');
  return (
    <ListRow
      testID={`property-row-${p.id}`}
      divider={divider}
      leading={
        <View style={{ width: 34, alignItems: 'center' }}>
          <Text variant="title2">{flag(p.country) || '🏠'}</Text>
        </View>
      }
      title={p.name}
      subtitle={[t(`occupancy.${p.occupancy}`), location, fmt.money(position.marketValue, p.currency, { compact: true })]
        .filter(Boolean)
        .join(' · ')}
      value={t('analyze.cashFlowShort', { value: fmt.money(position.monthlyNetCashFlow, p.currency, { signed: true, wholeUnits: true }) })}
      valueTone={position.monthlyNetCashFlow.isNegative() ? 'negative' : 'default'}
      trailing={p.isDemo ? <Badge label={t('common.sample')} tone="info" /> : undefined}
      onPress={() => router.push({ pathname: '/property/[id]', params: { id: p.id } })}
    />
  );
}
