import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ListRow, Text } from '@/components/ui';
import type { SavedAnalysis } from '@/domain/types';
import { flag } from '@/domain/reference';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { analyzeInvestment } from '@/lib/finance';

import { RowFigure } from './RowFigure';

/** One saved analysis with its two headline figures. */
export function AnalysisRow({ item, divider = true }: { readonly item: SavedAnalysis; readonly divider?: boolean }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const summary = useMemo(() => {
    try {
      const a = analyzeInvestment(item.inputs);
      return {
        net: a.metrics.netRentalYield.ok ? fmt.percent(a.metrics.netRentalYield.value) : t('common.notAvailable'),
        cash: fmt.money(a.monthlyCashFlow, a.currency, { signed: true, wholeUnits: true }),
        negative: a.monthlyCashFlow.isNegative(),
      };
    } catch {
      return null;
    }
  }, [item.inputs, fmt, t]);

  const location = [item.neighborhood, item.city].filter(Boolean).join(', ');
  const cash = summary ? t('analyze.cashFlowShort', { value: summary.cash }) : undefined;
  const demoListing = item.listingOrigin?.kind === 'demo' ? t('listings.demoBadge') : undefined;
  return (
    <ListRow
      testID={`analysis-row-${item.id}`}
      divider={divider}
      leading={
        <View style={{ width: 34, alignItems: 'center' }}>
          <Text variant="title2">{flag(item.country) || '🏠'}</Text>
        </View>
      }
      title={item.name}
      subtitle={[t(`opportunityStatus.${item.status}`), location, summary ? `${t('metrics.netYield')} ${summary.net}` : undefined]
        .filter(Boolean)
        .join(' · ')}
      footer={<RowFigure value={cash} negative={summary?.negative} sample={item.isDemo} badge={demoListing} />}
      footerLabel={[cash, item.isDemo ? t('common.sample') : undefined, demoListing].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/analysis/[id]', params: { id: item.id } })}
    />
  );
}
