/**
 * Full presentation of an investment analysis: headline metrics, purchase
 * cost, year-1 statement, financing, projection, scenarios, risk flags and
 * data quality. Every unavailable figure says why. Every projection carries
 * the disclaimer.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BarChart, LineChart } from '@/components/charts';
import { KeyValue } from '@/components/common/KeyValue';
import { ProGate } from '@/components/common/ProGate';
import { Badge, Card, Disclaimer, Icon, MetricGrid, MetricTile, Segmented, Section, Text } from '@/components/ui';
import { computeResults, defaultHorizon } from '@/features/analysis/compute';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import {
  PROJECTION_HORIZONS,
  type Decimal,
  type InvestmentInputs,
  type Metric,
  type PriceKind,
  type Provenance,
  type QualityField,
  type RiskFlag,
  type ScenarioKind,
} from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { DataQualityCard } from './DataQualityCard';
import { RiskFlagList } from './RiskFlagList';

export interface ResultsViewProps {
  readonly inputs: InvestmentInputs;
  readonly provenance: Partial<Record<QualityField, Provenance>>;
  readonly priceKind: PriceKind;
  readonly header: React.ReactNode;
}

const SCENARIOS: readonly ScenarioKind[] = ['pessimistic', 'base', 'optimistic'];

export function ResultsView({ inputs, provenance, priceKind, header }: ResultsViewProps) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const { isPro, limits } = usePlan();
  const [horizon, setHorizon] = useState(() => defaultHorizon(inputs, limits.projectionYears));

  const outcome = useMemo(
    () => computeResults({ inputs, provenance, priceKind, horizonYears: horizon, withScenarios: isPro }),
    [inputs, provenance, priceKind, horizon, isPro],
  );

  if (!outcome.ok) {
    return (
      <Card>
        <Text variant="headline">{t('common.errorTitle')}</Text>
        <Text variant="footnote" color="textSecondary">
          {t('unavailable.invalid_input')}
        </Text>
      </Card>
    );
  }

  const { analysis: a, projection: p, scenarios, quality, flags } = outcome.results;
  const c = a.currency;
  const money = (d: Decimal) => fmt.money(d, c);
  const pct = (m: Metric<Decimal>) => (m.ok ? fmt.percent(m.value) : null);
  const tone = (d: Decimal) => (d.isNegative() ? 'negative' : d.isZero() ? 'default' : 'positive') as 'negative' | 'default' | 'positive';
  const horizonOptions = [...new Set([...PROJECTION_HORIZONS, inputs.assumptions?.holdingPeriodYears ?? 10])]
    .filter((y) => y <= 30)
    .sort((x, y) => x - y);

  return (
    <View>
      {header}

      <Section title={t('results.headline')}>
        <Card>
          <MetricTile
            label={t('metrics.monthlyCashFlow')}
            value={fmt.money(a.monthlyCashFlow, c, { signed: true })}
            caption={t('results.perMonthCaption')}
            tone={tone(a.monthlyCashFlow)}
            size="lg"
            testID="result-monthly-cash-flow"
          />
          <View style={{ height: spacing.xl }} />
          <MetricGrid>
            <MetricTile label={t('metrics.netYield')} value={pct(a.metrics.netRentalYield)} metric={a.metrics.netRentalYield} testID="result-net-yield" />
            <MetricTile label={t('metrics.grossYield')} value={pct(a.metrics.grossRentalYield)} metric={a.metrics.grossRentalYield} testID="result-gross-yield" />
            <MetricTile label={t('metrics.capRate')} value={pct(a.metrics.capRate)} metric={a.metrics.capRate} />
            <MetricTile label={t('metrics.cashOnCash')} value={pct(a.metrics.cashOnCash)} metric={a.metrics.cashOnCash} />
            <MetricTile label={t('metrics.initialCash')} value={money(a.initialCashInvested)} />
            <MetricTile
              label={t('metrics.dscr')}
              value={a.metrics.debtServiceCoverage.ok ? fmt.multiple(a.metrics.debtServiceCoverage.value) : null}
              metric={a.metrics.debtServiceCoverage}
            />
            <MetricTile label={t('metrics.loanToValue')} value={pct(a.metrics.loanToValue)} metric={a.metrics.loanToValue} />
            <MetricTile
              label={t('metrics.breakEvenOccupancy')}
              value={pct(a.metrics.breakEvenOccupancy)}
              metric={a.metrics.breakEvenOccupancy}
            />
            <MetricTile
              label={t('metrics.payback')}
              value={a.metrics.paybackYears.ok ? t('metrics.paybackValue', { value: fmt.number(a.metrics.paybackYears.value, 1) }) : null}
              metric={a.metrics.paybackYears}
            />
            <MetricTile
              label={t('metrics.pricePerSqm')}
              value={a.metrics.pricePerSqm.ok ? fmt.money(a.metrics.pricePerSqm.value, c, { wholeUnits: true }) : null}
              metric={a.metrics.pricePerSqm}
            />
          </MetricGrid>
        </Card>
      </Section>

      <Section title={t('risk.title')}>
        <RiskFlagList flags={flags} currency={c} />
      </Section>

      <Section title={t('results.acquisition')}>
        <Card>
          <KeyValue label={t('results.purchasePrice')} value={money(a.acquisition.purchasePrice)} />
          <KeyValue label={t('results.transactionCosts')} value={money(a.acquisition.transactionCosts)} />
          {a.acquisition.initialCapex.isZero() ? null : (
            <KeyValue label={t('results.initialCapex')} value={money(a.acquisition.initialCapex)} />
          )}
          <KeyValue label={t('metrics.totalAcquisitionCost')} value={money(a.acquisition.totalAcquisitionCost)} emphasis />
          {a.financing ? (
            <>
              <KeyValue label={t('results.loan')} value={money(a.financing.loanAmount.negated())} indent />
              <KeyValue label={t('results.loanFees')} value={money(a.financing.fees)} indent />
            </>
          ) : null}
          <KeyValue label={t('results.cashNeeded')} value={money(a.initialCashInvested)} emphasis />
        </Card>
      </Section>

      <Section title={t('results.operating')}>
        <Card>
          <KeyValue label={t('results.scheduledRent')} value={money(a.firstYear.scheduledRent)} />
          <KeyValue label={t('results.vacancyLoss')} value={money(a.firstYear.vacancyLoss.negated())} indent />
          {a.firstYear.otherIncome.isZero() ? null : (
            <KeyValue label={t('results.otherIncome')} value={money(a.firstYear.otherIncome)} />
          )}
          <KeyValue label={t('results.operatingExpenses')} value={money(a.firstYear.operatingExpenses.negated())} />
          <KeyValue label={t('metrics.noi')} value={money(a.firstYear.noi)} emphasis />
          {a.firstYear.capexReserve.isZero() ? null : (
            <KeyValue label={t('results.capexReserve')} value={money(a.firstYear.capexReserve.negated())} />
          )}
          {a.financing ? (
            <>
              <KeyValue label={t('results.debtService')} value={money(a.firstYear.debtService.negated())} />
              <KeyValue label={t('results.interest')} value={money(a.firstYear.interest)} indent />
              <KeyValue label={t('results.principal')} value={money(a.firstYear.principal)} indent />
            </>
          ) : null}
          <KeyValue label={t('metrics.annualCashFlow')} value={fmt.money(a.firstYear.cashFlow, c, { signed: true })} emphasis tone={tone(a.firstYear.cashFlow)} />
        </Card>
      </Section>

      {a.financing ? (
        <Section title={t('results.financing')}>
          <Card>
            <KeyValue label={t('results.loan')} value={money(a.financing.loanAmount)} />
            <KeyValue label={t('results.downPayment')} value={money(a.financing.downPayment)} />
            <KeyValue label={t('metrics.monthlyPayment')} value={money(a.financing.monthlyPayment)} />
            <KeyValue label={t('results.totalInterest')} value={money(a.financing.totalInterest)} />
            <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
              <Text variant="caption" color="textSecondary">
                {t('results.remainingBalance')}
              </Text>
              <LineChart
                data={yearEndBalances(a.financing.schedule, a.financing.loanAmount).map((v, i) => ({ label: `${i}`, value: v }))}
                formatValue={(v) => fmt.money(v, c, { compact: true })}
                accessibilityLabel={t('results.remainingBalance')}
                color={colors.chart[1]}
              />
            </View>
          </Card>
        </Section>
      ) : null}

      <Section title={t('results.projection')} caption={t('common.years', { count: horizon })}>
        <Segmented
          value={String(horizon)}
          accessibilityLabel={t('results.horizon')}
          onChange={(v) => {
            const years = Number(v);
            if (years > limits.projectionYears) {
              openPaywall('long_projections');
              return;
            }
            setHorizon(years);
          }}
          options={horizonOptions.map((y) => ({
            value: String(y),
            label: y > limits.projectionYears ? `${y} 🔒` : String(y),
          }))}
        />
        {!isPro ? (
          <Text variant="caption" color="textTertiary">
            {t('results.horizonLocked', { years: limits.projectionYears })}
          </Text>
        ) : null}
        <Card>
          <MetricGrid>
            <MetricTile label={t('metrics.irrNominal')} value={pct(p.nominal.irr)} metric={p.nominal.irr} testID="result-irr" />
            <MetricTile label={t('metrics.irrReal')} value={pct(p.real.irr)} metric={p.real.irr} />
            {p.currencyAdjusted.ok && p.currencyAdjusted.value.currency !== c ? (
              <MetricTile
                label={t('metrics.irrCurrency', { currency: p.currencyAdjusted.value.currency })}
                value={pct(p.currencyAdjusted.value.irr)}
                metric={p.currencyAdjusted.value.irr}
              />
            ) : !p.currencyAdjusted.ok ? (
              <MetricTile
                label={t('metrics.irrCurrency', { currency: inputs.currencyContext?.reportingCurrency ?? '' })}
                value={null}
                metric={p.currencyAdjusted}
              />
            ) : null}
            <MetricTile
              label={t('metrics.equityMultiple')}
              value={p.equityMultiple.ok ? fmt.multiple(p.equityMultiple.value) : null}
              metric={p.equityMultiple}
            />
            <MetricTile
              label={t('metrics.npv')}
              value={p.npv.ok ? fmt.money(p.npv.value, c, { signed: true }) : null}
              metric={p.npv}
              caption={p.npv.ok ? undefined : t('results.npvNeedsRate')}
            />
            <MetricTile label={t('metrics.totalProfit')} value={fmt.money(p.totalProfit, c, { signed: true })} tone={tone(p.totalProfit)} />
          </MetricGrid>
          {p.notes.map((note) => (
            <View key={note} style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md }}>
              <Icon name="info" size={13} color={colors.textTertiary} />
              <Text variant="caption" color="textTertiary" style={{ flex: 1 }}>
                {t(`notes.${note}`)}
              </Text>
            </View>
          ))}
        </Card>
        <Card>
          <KeyValue label={t('results.salePrice')} value={money(p.exit.salePrice)} />
          <KeyValue label={t('results.sellingCosts')} value={money(p.exit.sellingCosts.negated())} indent />
          {p.exit.loanRepayment.isZero() ? null : (
            <KeyValue label={t('results.loanRepayment')} value={money(p.exit.loanRepayment.negated())} indent />
          )}
          <KeyValue label={t('results.netProceeds')} value={money(p.exit.netSaleProceeds)} emphasis tone={tone(p.exit.netSaleProceeds)} />
        </Card>
        <Card>
          <Text variant="caption" color="textSecondary" style={{ marginBottom: spacing.sm }}>
            {t('results.cumulativeCashFlow')}
          </Text>
          <BarChart
            data={p.cumulativeCashFlow.map((v, i) => ({ label: `${i}`, value: v.toNumber() }))}
            formatValue={(v) => fmt.money(v, c, { compact: true })}
            accessibilityLabel={t('results.cumulativeCashFlow')}
          />
          <Text variant="caption" color="textSecondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
            {t('results.equityOverTime')}
          </Text>
          <LineChart
            data={p.years.map((y) => ({ label: `${y.year}`, value: y.closingEquity.toNumber() }))}
            formatValue={(v) => fmt.money(v, c, { compact: true })}
            accessibilityLabel={t('results.equityOverTime')}
          />
        </Card>
      </Section>

      <Section title={t('results.scenarios')} caption={t('results.scenariosBody')}>
        {scenarios ? (
          <Card>
            <ScenarioTable
              rows={[
                {
                  label: t('metrics.irrNominal'),
                  values: SCENARIOS.map((k) => (scenarios[k].nominal.irr.ok ? fmt.percent(scenarios[k].nominal.irr.value) : '—')),
                },
                {
                  label: t('results.year1CashFlow'),
                  values: SCENARIOS.map((k) => fmt.money(scenarios[k].years[0]!.cashFlow, c, { compact: true, signed: true })),
                },
                {
                  label: t('metrics.equityMultiple'),
                  values: SCENARIOS.map((k) => (scenarios[k].equityMultiple.ok ? fmt.multiple(scenarios[k].equityMultiple.value) : '—')),
                },
                {
                  label: t('results.exitEquity'),
                  values: SCENARIOS.map((k) => fmt.money(scenarios[k].exit.netSaleProceeds, c, { compact: true })),
                },
              ]}
              headers={SCENARIOS.map((k) => t(`results.${k}`))}
            />
          </Card>
        ) : (
          <ProGate feature="scenarios" message={t('results.scenarioLocked')} />
        )}
      </Section>

      <Section title={t('quality.title')}>
        <DataQualityCard quality={quality} provenance={provenance} priceKind={priceKind} />
      </Section>

      <Disclaimer variant="projection" />
    </View>
  );
}

/** Loan balance at the start (index 0) and the end of each year. */
export function yearEndBalances(schedule: readonly { balance: Decimal }[], principal: Decimal): number[] {
  const out = [principal.toNumber()];
  for (let m = 11; m < schedule.length; m += 12) out.push(schedule[m]!.balance.toNumber());
  if (schedule.length % 12 !== 0) out.push(schedule.at(-1)!.balance.toNumber());
  return out;
}

function ScenarioTable({ headers, rows }: { readonly headers: readonly string[]; readonly rows: readonly { label: string; values: readonly string[] }[] }) {
  const { colors, spacing } = useTheme();
  return (
    <View accessibilityRole="summary">
      <View style={{ flexDirection: 'row', paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flex: 1.3 }} />
        {headers.map((h) => (
          <Text key={h} variant="caption" color="textSecondary" style={{ flex: 1, textAlign: 'right' }} numberOfLines={1}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View
          key={r.label}
          accessible
          accessibilityLabel={`${r.label}: ${headers.map((h, i) => `${h} ${r.values[i]}`).join(', ')}`}
          style={{ flexDirection: 'row', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}
        >
          <Text variant="footnote" style={{ flex: 1.3 }}>
            {r.label}
          </Text>
          {r.values.map((v, i) => (
            <Text key={i} variant="figureS" style={{ flex: 1, textAlign: 'right' }} numberOfLines={1} adjustsFontSizeToFit>
              {v}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Small summary line used in lists: provenance badges for price and rent. */
export function SourceBadges({ provenance }: { readonly provenance: Partial<Record<QualityField, Provenance>> }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const rent = provenance.monthlyRent ?? 'estimate';
  return (
    <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
      <Badge label={`${t('quality.field.monthlyRent')}: ${t(`provenance.${rent}`)}`} tone={rent === 'confirmed' ? 'positive' : 'neutral'} />
    </View>
  );
}

export type { RiskFlag };
