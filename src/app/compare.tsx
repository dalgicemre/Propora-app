/**
 * Side-by-side comparison of saved analyses, scored with the user's own
 * priorities. The score is relative to the opportunities selected; it is not
 * a recommendation and no property is labelled a sure investment.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { Collapsible } from '@/components/common/Collapsible';
import { LoadingList } from '@/components/common/StateViews';
import { Stepper } from '@/components/forms/Stepper';
import { Badge, Card, Chip, Disclaimer, EmptyState, Screen, Section, Segmented, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import type { SavedAnalysis } from '@/domain/types';
import { computeResults, defaultHorizon } from '@/features/analysis/compute';
import { isSampleId } from '@/features/sample/sampleData';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { PRO_LIMITS } from '@/features/subscription/plan';
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import {
  CRITERION_DIRECTION,
  D,
  fxRateBetween,
  MONEY_CRITERIA,
  PRIORITY_PRESETS,
  scoreComparison,
  type ComparisonCandidate,
  type ComparisonCriterion,
  type Decimal,
  type FxRate,
  type PriorityPreset,
  type Weights,
} from '@/lib/finance';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const CRITERIA: readonly ComparisonCriterion[] = [
  'netYield',
  'grossYield',
  'cashOnCash',
  'monthlyCashFlow',
  'irr',
  'debtServiceCoverage',
  'paybackYears',
  'initialCashInvested',
  'purchasePrice',
  'totalAcquisitionCost',
  'pricePerSqm',
  'monthlyRent',
  'projectedExitValue',
  'dataCompleteness',
  'sourceReliability',
];

const PRESETS: readonly PriorityPreset[] = ['balanced', 'income', 'growth', 'low_capital'];

/** Units of `to` per unit of the analysis currency: the user's rates first, then the rate saved with the analysis. */
function moneyFactor(a: SavedAnalysis, to: string, rates: readonly FxRate[]): Decimal | null {
  const from = a.inputs.currency;
  const rate = fxRateBetween(from, to, rates);
  if (rate.ok) return rate.value;
  const ctx = a.inputs.currencyContext;
  if (ctx?.reportingCurrency === to && ctx.fxRate !== undefined && D(ctx.fxRate).greaterThan(0)) return D(ctx.fxRate);
  return null;
}

function formatCriterion(criterion: ComparisonCriterion, value: Decimal, currency: string, fmt: Formatters, years: (n: number) => string) {
  if (MONEY_CRITERIA.has(criterion)) return fmt.money(value, currency, { wholeUnits: true });
  if (criterion === 'debtServiceCoverage') return fmt.multiple(value);
  if (criterion === 'paybackYears') return years(Number(value.toDecimalPlaces(1)));
  return fmt.percent(value, criterion === 'dataCompleteness' || criterion === 'sourceReliability' ? 0 : 2);
}

export default function CompareScreen() {
  const params = useLocalSearchParams<{ ids?: string }>();
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const { isPro, limits } = usePlan();
  const analyses = useAnalyses();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const fxRates = useSettings((s) => s.fxRates);

  // null until the user picks: then the ids passed in, or the two most recent analyses.
  const [picked, setPicked] = useState<string[] | null>(() => (params.ids ? params.ids.split(',').filter(Boolean) : null));
  const [preset, setPreset] = useState<PriorityPreset>('balanced');
  const [weights, setWeights] = useState<Weights>(PRIORITY_PRESETS.balanced);
  const tracked = useRef(false);

  const items = useMemo(() => analyses.data ?? [], [analyses.data]);
  const selected = useMemo(
    () => picked ?? [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 2).map((a) => a.id),
    [picked, items],
  );
  const setSelected = setPicked;

  const chosen = useMemo(() => items.filter((a) => selected.includes(a.id)), [items, selected]);
  const currencies = new Set(chosen.map((a) => a.inputs.currency));
  const mixed = currencies.size > 1;
  const compareCurrency = mixed ? reportingCurrency : (chosen[0]?.inputs.currency ?? reportingCurrency);

  const scored = useMemo(() => {
    if (chosen.length < 2) return null;
    const candidates: ComparisonCandidate[] = [];
    for (const a of chosen) {
      const outcome = computeResults({
        inputs: a.inputs,
        provenance: a.provenance,
        priceKind: a.priceKind,
        horizonYears: defaultHorizon(a.inputs, limits.projectionYears),
        withScenarios: false,
      });
      if (!outcome.ok) continue;
      candidates.push({
        id: a.id,
        analysis: outcome.results.analysis,
        projection: outcome.results.projection,
        dataQuality: outcome.results.quality,
        moneyFactor: mixed ? moneyFactor(a, compareCurrency, fxRates) : undefined,
      });
    }
    return scoreComparison(candidates, weights);
  }, [chosen, weights, mixed, compareCurrency, fxRates, limits.projectionYears]);

  useEffect(() => {
    if (scored && !tracked.current) {
      tracked.current = true;
      track('comparison_viewed', { count: scored.length });
    }
  }, [scored]);

  if (analyses.isLoading) {
    return (
      <Screen underHeader>
        <LoadingList />
      </Screen>
    );
  }

  if (items.length < 2) {
    return (
      <Screen underHeader>
        <EmptyState
          icon="compare"
          title={t('compare.pick')}
          body={t('compare.needTwo')}
          actionLabel={t('analyze.newAnalysis')}
          onAction={() => router.push('/analysis/edit')}
        />
      </Screen>
    );
  }

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      setSelected(selected.filter((x) => x !== id));
      return;
    }
    if (selected.length >= limits.comparisonItems) {
      if (!isPro) openPaywall('comparison');
      return;
    }
    setSelected([...selected, id]);
  };

  const choosePreset = (p: PriorityPreset) => {
    setPreset(p);
    setWeights(PRIORITY_PRESETS[p]);
  };

  const nameOf = (id: string) => items.find((a) => a.id === id)?.name ?? '';
  const ranked = scored ? [...scored].sort((a, b) => a.rank - b.rank) : [];
  const activeCriteria = CRITERIA.filter((c) => (weights[c] ?? 0) > 0);
  const years = (n: number) => t('common.years', { count: n });

  return (
    <Screen underHeader testID="compare-screen">
      <Section title={t('compare.pick')} caption={isPro ? t('compare.pickBody') : t('compare.pickLimit', { limit: limits.comparisonItems, pro: PRO_LIMITS.comparisonItems })}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {items.map((a) => (
            <Chip
              key={a.id}
              label={isSampleId(a.id) ? `${a.name} · ${t('common.sample')}` : a.name}
              selected={selected.includes(a.id)}
              onPress={() => toggle(a.id)}
              testID={`compare-pick-${a.id}`}
            />
          ))}
        </View>
      </Section>

      <Section title={t('compare.priorities')}>
        <Segmented
          value={preset}
          onChange={choosePreset}
          size="sm"
          accessibilityLabel={t('compare.priorities')}
          options={PRESETS.map((p) => ({ value: p, label: t(`compare.presets.${p}`) }))}
        />
        <Collapsible title={t('compare.customize')} subtitle={t('compare.weightsBody')} testID="compare-weights">
          {CRITERIA.map((c) => (
            <Stepper
              key={c}
              label={t(`compare.criteria.${c}`)}
              caption={CRITERION_DIRECTION[c] === 'higher_is_better' ? t('compare.higherBetter') : t('compare.lowerBetter')}
              value={weights[c] ?? 0}
              min={0}
              max={5}
              onChange={(v) => setWeights({ ...weights, [c]: v })}
            />
          ))}
        </Collapsible>
      </Section>

      {mixed ? (
        <Card tone="muted" style={{ marginBottom: spacing.xl }}>
          <Text variant="footnote" color="textSecondary">
            {t('compare.mixedCurrencies')}
          </Text>
        </Card>
      ) : null}

      {scored ? (
        <>
          <Section title={t('compare.score')} caption={t('compare.scoreHelp')}>
            {ranked.map((s) => (
              <Card key={s.id} testID={`compare-score-${s.rank}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Text variant="headline" color="accentText">
                    {t('compare.rank', { rank: s.rank })}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="headline" numberOfLines={1}>
                      {nameOf(s.id)}
                    </Text>
                    <Text variant="caption" color="textSecondary">
                      {t('compare.coverage', { value: fmt.percent(s.coverage, 0) })}
                    </Text>
                  </View>
                  <Text variant="figureM">{s.score ? fmt.number(s.score, 0) : t('common.notAvailable')}</Text>
                </View>
              </Card>
            ))}
          </Section>

          {activeCriteria.map((criterion) => {
            const rows = scored.map((s) => ({ id: s.id, entry: s.breakdown.find((b) => b.criterion === criterion) }));
            const best = rows.reduce<Decimal | null>((acc, r) => {
              const n = r.entry?.normalized;
              return n && (!acc || n.greaterThan(acc)) ? n : acc;
            }, null);
            const distinct = new Set(rows.map((r) => r.entry?.value?.toString() ?? '')).size > 1;
            return (
              <Section
                key={criterion}
                title={t(`compare.criteria.${criterion}`)}
                caption={CRITERION_DIRECTION[criterion] === 'higher_is_better' ? t('compare.higherBetter') : t('compare.lowerBetter')}
              >
                <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
                  {rows.map((r, i) => {
                    const value = r.entry?.value;
                    const isBest = distinct && best !== null && !!r.entry?.normalized?.equals(best);
                    return (
                      <View
                        key={r.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.sm,
                          paddingVertical: spacing.md,
                          borderBottomWidth: i < rows.length - 1 ? 1 : 0,
                          borderBottomColor: colors.border,
                        }}
                      >
                        <Text variant="subhead" style={{ flex: 1 }} numberOfLines={1}>
                          {nameOf(r.id)}
                        </Text>
                        {isBest ? <Badge label={t('compare.best')} tone="positive" /> : null}
                        <Text variant="figureS" color={value ? 'text' : 'textTertiary'}>
                          {value ? formatCriterion(criterion, value, compareCurrency, fmt, years) : t('common.notAvailable')}
                        </Text>
                      </View>
                    );
                  })}
                </Card>
              </Section>
            );
          })}
        </>
      ) : (
        <Card tone="muted">
          <Text variant="footnote" color="textSecondary">
            {t('compare.pickBody')}
          </Text>
        </Card>
      )}

      <Disclaimer variant="comparison" />
    </Screen>
  );
}
