/**
 * Quick calculators, usable before sign-up: rental yield and mortgage.
 * Same engine as the full analyzer; results update as you type.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { yearEndBalances } from '@/components/analysis/ResultsView';
import { LineChart } from '@/components/charts';
import { KeyValue } from '@/components/common/KeyValue';
import { Button, Card, Disclaimer, MetricGrid, MetricTile, NumberField, Screen, Section, Segmented, SelectField, Text } from '@/components/ui';
import { newDraft, useAnalysisDraft } from '@/features/analysis/draft';
import { useFormat } from '@/hooks/useFormat';
import { useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import {
  amortizationSchedule,
  analyzeInvestment,
  D,
  monthlyPayment,
  sum,
  totalInterest,
  validateInvestmentInputs,
  type Decimal,
  type Metric,
} from '@/lib/finance';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

type Mode = 'yield' | 'mortgage';

export default function CalculatorScreen() {
  // From a listing: both tools start at its asking price, in its currency; the yield also at its rent estimate, if it has one.
  const params = useLocalSearchParams<{ mode?: Mode; price?: string; currency?: string; rent?: string; rentCount?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'mortgage' ? 'mortgage' : 'yield');
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const currencyOptions = useCurrencyOptions();
  const listingCurrency = currencyOptions.some((o) => o.value === params.currency) ? params.currency : undefined;
  const listingPrice = listingCurrency && params.price && isPositiveNumber(params.price) ? params.price : undefined;
  const listingRent = listingPrice && params.rent && isPositiveNumber(params.rent) ? params.rent : undefined;
  const rentCount = Number(params.rentCount) || 0;
  const [currency, setCurrency] = useState(listingCurrency ?? reportingCurrency);
  const { t } = useTranslation();

  return (
    <Screen underHeader testID="calculator-screen">
      <Section>
        <Segmented
          value={mode}
          onChange={setMode}
          accessibilityLabel={t('calculator.title')}
          options={[
            { value: 'yield', label: t('calculator.yield') },
            { value: 'mortgage', label: t('calculator.mortgage') },
          ]}
        />
        <SelectField label={t('analyzer.currency')} value={currency} options={currencyOptions} onChange={setCurrency} />
      </Section>
      {mode === 'yield' ? (
        <YieldCalculator
          currency={currency}
          listingPrice={currency === listingCurrency ? listingPrice : undefined}
          listingRent={currency === listingCurrency ? listingRent : undefined}
          rentCount={rentCount}
        />
      ) : (
        <MortgageCalculator currency={currency} listingPrice={currency === listingCurrency ? listingPrice : undefined} />
      )}
    </Screen>
  );
}

function YieldCalculator({
  currency,
  listingPrice,
  listingRent,
  rentCount,
}: {
  readonly currency: string;
  readonly listingPrice?: string;
  readonly listingRent?: string;
  readonly rentCount: number;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const setDraft = useAnalysisDraft((s) => s.setDraft);
  const [price, setPrice] = useState<string | undefined>(listingPrice);
  const [rent, setRent] = useState<string | undefined>(listingRent);
  const [costs, setCosts] = useState<string>();
  const [buying, setBuying] = useState<string | undefined>('0.08');
  const [down, setDown] = useState<string>();
  const [rate, setRate] = useState<string>();
  const [term, setTerm] = useState<string | undefined>('25');

  const leveraged = down !== undefined && D(down).lessThan(1);
  const result = useMemo(() => {
    const raw = {
      currency,
      purchasePrice: price,
      monthlyRent: rent,
      acquisition: buying ? { otherAcquisitionCosts: { kind: 'percent', rate: buying, base: 'purchase_price' } } : undefined,
      operatingExpenses: costs ? { otherOperatingExpenses: { kind: 'fixed', amount: D(costs).times(12).toString() } } : undefined,
      financing:
        leveraged && rate && term
          ? {
              loanAmount: { kind: 'percent', rate: D(1).minus(down!).toString(), base: 'purchase_price' },
              annualInterestRate: rate,
              termYears: Number(term),
            }
          : null,
    };
    const v = validateInvestmentInputs(raw);
    if (!v.valid) return null;
    try {
      return analyzeInvestment(v.inputs);
    } catch {
      return null;
    }
  }, [currency, price, rent, costs, buying, down, rate, term, leveraged]);

  const pct = (m: Metric<Decimal>) => (m.ok ? fmt.percent(m.value) : null);

  const openFull = () => {
    const d = newDraft({ currency, reportingCurrency });
    setDraft({
      ...d,
      purchasePrice: price,
      monthlyRent: rent,
      acquisition: { ...d.acquisition, otherAcquisitionCosts: { mode: 'percent', value: buying, base: 'purchase_price' } },
      operating: costs
        ? { ...d.operating, otherOperatingExpenses: { mode: 'fixed', value: D(costs).times(12).toString(), base: 'effective_rent' } }
        : d.operating,
      useLoan: leveraged,
      loan: leveraged
        ? { ...d.loan, amount: { mode: 'percent', value: D(1).minus(down!).toString(), base: 'purchase_price' }, rate, termYears: term }
        : d.loan,
    });
    router.push({ pathname: '/analysis/edit', params: { draft: '1' } });
  };

  return (
    <>
      <Section>
        <NumberField
          label={t('calculator.price')}
          value={price}
          onChange={setPrice}
          suffix={currency}
          hint={listingPrice ? t('calculator.fromListing', { price: fmt.money(listingPrice, currency, { wholeUnits: true }) }) : undefined}
          testID="calc-price"
        />
        <NumberField
          label={t('calculator.rent')}
          value={rent}
          onChange={setRent}
          suffix={currency}
          hint={listingRent ? t('calculator.rentFromEvidence', { count: rentCount, rent: fmt.money(listingRent, currency, { wholeUnits: true }) }) : undefined}
          testID="calc-rent"
        />
        <NumberField label={t('calculator.costs')} value={costs} onChange={setCosts} suffix={currency} />
        <NumberField label={t('calculator.buyingCosts')} hint={t('calculator.buyingCostsHint')} mode="percent" value={buying} onChange={setBuying} />
        <NumberField label={t('calculator.downPayment')} hint={t('calculator.downPaymentHint')} mode="percent" value={down} onChange={setDown} />
        {leveraged ? (
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <NumberField label={t('calculator.rate')} mode="percent" value={rate} onChange={setRate} />
            </View>
            <View style={{ flex: 1 }}>
              <NumberField label={t('calculator.term')} mode="integer" value={term} onChange={setTerm} />
            </View>
          </View>
        ) : null}
      </Section>
      <Section>
        {result ? (
          <Card testID="calc-results">
            <MetricTile
              label={t('metrics.monthlyCashFlow')}
              value={fmt.money(result.monthlyCashFlow, currency, { signed: true })}
              tone={result.monthlyCashFlow.isNegative() ? 'negative' : 'positive'}
              size="lg"
              testID="calc-cash-flow"
            />
            <View style={{ height: spacing.lg }} />
            <MetricGrid>
              <MetricTile label={t('metrics.grossYield')} value={pct(result.metrics.grossRentalYield)} metric={result.metrics.grossRentalYield} testID="calc-gross-yield" />
              <MetricTile label={t('metrics.netYield')} value={pct(result.metrics.netRentalYield)} metric={result.metrics.netRentalYield} />
              <MetricTile label={t('metrics.cashOnCash')} value={pct(result.metrics.cashOnCash)} metric={result.metrics.cashOnCash} />
              <MetricTile label={t('metrics.initialCash')} value={fmt.money(result.initialCashInvested, currency, { wholeUnits: true })} />
            </MetricGrid>
          </Card>
        ) : (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('calculator.enterValues')}
            </Text>
          </Card>
        )}
        <Button label={t('calculator.openFull')} variant="secondary" icon="analyze" onPress={openFull} testID="calc-open-full" />
      </Section>
      <Disclaimer variant="projection" />
    </>
  );
}

function isPositiveNumber(v: string): boolean {
  try {
    return D(v).greaterThan(0);
  } catch {
    return false;
  }
}

function MortgageCalculator({ currency, listingPrice }: { readonly currency: string; readonly listingPrice?: string }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const [amount, setAmount] = useState<string | undefined>(listingPrice);
  const [rate, setRate] = useState<string>();
  const [term, setTerm] = useState<string | undefined>('25');
  const [io, setIo] = useState<string>();

  const result = useMemo(() => {
    if (!amount || rate === undefined || !term) return null;
    try {
      const terms = {
        principal: amount,
        annualRate: rate,
        termMonths: Number(term) * 12,
        interestOnlyMonths: io ? Number(io) * 12 : 0,
      };
      if (D(amount).lessThanOrEqualTo(0)) return null;
      const schedule = amortizationSchedule(terms);
      return {
        payment: monthlyPayment(terms),
        interest: totalInterest(schedule),
        paid: sum(schedule.map((r) => r.payment)),
        balances: yearEndBalances(schedule, D(amount)),
        firstPayment: schedule[0]?.payment ?? D(0),
      };
    } catch {
      return null;
    }
  }, [amount, rate, term, io]);

  return (
    <>
      <Section>
        <NumberField
          label={t('calculator.loanAmount')}
          value={amount}
          onChange={setAmount}
          suffix={currency}
          hint={listingPrice ? t('calculator.loanFromListing', { price: fmt.money(listingPrice, currency, { wholeUnits: true }) }) : undefined}
          testID="mortgage-amount"
        />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <NumberField label={t('calculator.rate')} mode="percent" value={rate} onChange={setRate} testID="mortgage-rate" />
          </View>
          <View style={{ flex: 1 }}>
            <NumberField label={t('calculator.term')} mode="integer" value={term} onChange={setTerm} />
          </View>
        </View>
        <NumberField label={t('calculator.interestOnly')} mode="integer" value={io} onChange={setIo} />
      </Section>
      <Section>
        {result ? (
          <Card testID="mortgage-results">
            <MetricTile
              label={t('metrics.monthlyPayment')}
              value={fmt.money(io ? result.firstPayment : result.payment, currency)}
              size="lg"
              testID="mortgage-payment"
            />
            <View style={{ height: spacing.md }} />
            <KeyValue label={t('calculator.totalInterest')} value={fmt.money(result.interest, currency)} />
            <KeyValue label={t('calculator.totalPaid')} value={fmt.money(result.paid, currency)} emphasis />
            <Text variant="caption" color="textSecondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
              {t('calculator.balanceChart')}
            </Text>
            <LineChart
              data={result.balances.map((v, i) => ({ label: `${i}`, value: v }))}
              formatValue={(v) => fmt.money(v, currency, { compact: true })}
              accessibilityLabel={t('calculator.balanceChart')}
              color={colors.chart[1]}
            />
          </Card>
        ) : (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('calculator.enterLoan')}
            </Text>
          </Card>
        )}
      </Section>
    </>
  );
}
