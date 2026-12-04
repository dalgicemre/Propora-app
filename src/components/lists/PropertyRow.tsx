import { router } from 'expo-router';
import { View } from 'react-native';

import { ListRow, Text } from '@/components/ui';
import type { PropertyPosition } from '@/domain/portfolio';
import { flag } from '@/domain/reference';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';

import { RowFigure } from './RowFigure';

export function PropertyRow({ position, divider = true }: { readonly position: PropertyPosition; readonly divider?: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const p = position.property;
  const location = [p.neighborhood, p.city].filter(Boolean).join(', ');
  const cash = t('analyze.cashFlowShort', { value: fmt.money(position.monthlyNetCashFlow, p.currency, { signed: true, wholeUnits: true }) });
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
      footer={<RowFigure value={cash} negative={position.monthlyNetCashFlow.isNegative()} sample={p.isDemo} />}
      footerLabel={[cash, p.isDemo ? t('common.sample') : undefined].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/property/[id]', params: { id: p.id } })}
    />
  );
}
