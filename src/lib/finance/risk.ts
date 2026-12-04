/**
 * Rule-based risk flags. Deliberately NOT a single opaque "risk score":
 * each flag is one documented rule with a threshold, the observed value and
 * a severity, so users can see exactly why it was raised. Thresholds are
 * common lending and underwriting rules of thumb, not guarantees.
 */
import { D, Decimal } from './decimal';
import type { InvestmentAnalysis, Projection } from './analysis';
import type { DataQuality, PriceKind, Provenance } from './dataQuality';

export type RiskSeverity = 'info' | 'warning' | 'high';

export type RiskCode =
  | 'negative_cash_flow'
  | 'dscr_below_one'
  | 'dscr_thin'
  | 'high_ltv'
  | 'high_break_even_occupancy'
  | 'long_payback'
  | 'no_payback'
  | 'high_vacancy_assumption'
  | 'currency_mismatch'
  | 'low_data_completeness'
  | 'rent_not_confirmed'
  | 'price_is_asking'
  | 'irr_unavailable'
  | 'negative_exit_equity';

export interface RiskFlag {
  readonly code: RiskCode;
  readonly severity: RiskSeverity;
  readonly value?: Decimal;
  readonly threshold?: Decimal;
}

export const RISK_THRESHOLDS = {
  dscrMinimum: D('1.0'),
  dscrComfortable: D('1.25'),
  ltvHigh: D('0.80'),
  breakEvenOccupancyHigh: D('0.90'),
  paybackLongYears: D(25),
  vacancyHigh: D('0.15'),
  dataCompletenessLow: D('0.6'),
} as const;

export interface RiskContext {
  readonly analysis: InvestmentAnalysis;
  readonly projection?: Projection;
  readonly dataQuality?: DataQuality;
  readonly vacancyRate?: Decimal;
  readonly reportingCurrency?: string;
  readonly rentProvenance?: Provenance;
  readonly priceKind?: PriceKind;
}

export function assessRiskFlags(ctx: RiskContext): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const { analysis: a, projection } = ctx;
  const t = RISK_THRESHOLDS;

  if (a.firstYear.cashFlow.isNegative()) {
    flags.push({ code: 'negative_cash_flow', severity: 'high', value: a.firstYear.cashFlow });
  }
  const dscr = a.metrics.debtServiceCoverage;
  if (dscr.ok) {
    if (dscr.value.lessThan(t.dscrMinimum)) {
      flags.push({ code: 'dscr_below_one', severity: 'high', value: dscr.value, threshold: t.dscrMinimum });
    } else if (dscr.value.lessThan(t.dscrComfortable)) {
      flags.push({ code: 'dscr_thin', severity: 'warning', value: dscr.value, threshold: t.dscrComfortable });
    }
  }
  const ltv = a.metrics.loanToValue;
  if (ltv.ok && ltv.value.greaterThan(t.ltvHigh)) {
    flags.push({ code: 'high_ltv', severity: 'warning', value: ltv.value, threshold: t.ltvHigh });
  }
  const beo = a.metrics.breakEvenOccupancy;
  if (beo.ok && beo.value.greaterThan(t.breakEvenOccupancyHigh)) {
    flags.push({
      code: 'high_break_even_occupancy',
      severity: beo.value.greaterThan(1) ? 'high' : 'warning',
      value: beo.value,
      threshold: t.breakEvenOccupancyHigh,
    });
  }
  const payback = a.metrics.paybackYears;
  if (!payback.ok && payback.reason === 'non_positive_noi') {
    flags.push({ code: 'no_payback', severity: 'high' });
  } else if (payback.ok && payback.value.greaterThan(t.paybackLongYears)) {
    flags.push({ code: 'long_payback', severity: 'warning', value: payback.value, threshold: t.paybackLongYears });
  }
  if (ctx.vacancyRate && ctx.vacancyRate.greaterThan(t.vacancyHigh)) {
    flags.push({ code: 'high_vacancy_assumption', severity: 'info', value: ctx.vacancyRate, threshold: t.vacancyHigh });
  }
  if (ctx.reportingCurrency && ctx.reportingCurrency.toUpperCase() !== a.currency.toUpperCase()) {
    flags.push({ code: 'currency_mismatch', severity: 'info' });
  }
  if (ctx.dataQuality && ctx.dataQuality.completeness.lessThan(t.dataCompletenessLow)) {
    flags.push({
      code: 'low_data_completeness',
      severity: 'warning',
      value: ctx.dataQuality.completeness,
      threshold: t.dataCompletenessLow,
    });
  }
  if (ctx.rentProvenance && ctx.rentProvenance !== 'confirmed') {
    flags.push({ code: 'rent_not_confirmed', severity: 'info' });
  }
  if (ctx.priceKind === 'asking') {
    flags.push({ code: 'price_is_asking', severity: 'info' });
  }
  if (projection) {
    if (!projection.nominal.irr.ok) flags.push({ code: 'irr_unavailable', severity: 'info' });
    if (projection.exit.netSaleProceeds.isNegative()) {
      flags.push({ code: 'negative_exit_equity', severity: 'high', value: projection.exit.netSaleProceeds });
    }
  }
  return flags;
}
