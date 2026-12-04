/**
 * Portfolio figures for the dashboard and portfolio screens, computed from the
 * user's records (plus sample records when sample data is on).
 */
import { useMemo } from 'react';

import { todayIso } from '@/data/ids';
import { useProperties, useValuations } from '@/data/hooks';
import { summarizePortfolio, upcomingItems, valueHistory } from '@/domain/portfolio';
import { sampleFxRates } from '@/features/sample/sampleData';
import { useSettings } from '@/stores/settings';

export function usePortfolio() {
  const properties = useProperties();
  const valuations = useValuations();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const fxRates = useSettings((s) => s.fxRates);
  const showSample = useSettings((s) => s.showSampleData);
  const today = todayIso();

  const data = useMemo(() => {
    if (!properties.data || !valuations.data) return null;
    const own = properties.data.filter((p) => !p.isDemo);
    const realCurrencies = new Set(own.map((p) => p.currency));
    const rates = showSample ? [...fxRates, ...sampleFxRates(reportingCurrency, realCurrencies)] : fxRates;
    const args = { properties: properties.data, valuations: valuations.data, fxRates: rates, reportingCurrency, today };
    const summary = summarizePortfolio(args);
    return {
      summary,
      history: valueHistory(args),
      upcoming: upcomingItems(summary.positions, today),
      ownCount: own.length,
      includesSample: properties.data.length > own.length,
    };
  }, [properties.data, valuations.data, fxRates, reportingCurrency, showSample, today]);

  return {
    data,
    isLoading: properties.isLoading || valuations.isLoading,
    error: properties.error ?? valuations.error,
    refetch: () => Promise.all([properties.refetch(), valuations.refetch()]),
  };
}
