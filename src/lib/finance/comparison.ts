/**
 * Side-by-side comparison with a transparent, user-weighted scoring model.
 *
 * Method (documented in docs/FINANCIAL_FORMULAS.md §Comparison):
 *  1. For each criterion, take every candidate's value.
 *  2. Normalise min–max across the candidates being compared, so the best
 *     value scores 1 and the worst 0 (direction-aware). When all candidates
 *     are equal the criterion scores 0.5 for everyone and cannot change the
 *     ranking.
 *  3. Weighted average of the normalised values with the user's weights.
 *     Criteria a candidate has no value for are left out of its average and
 *     reported as reduced coverage; they are never silently treated as zero.
 *
 * The score is relative to the properties compared. It is not a prediction
 * and never labels a property a guaranteed or recommended investment.
 */
import { D, Decimal, ZERO } from './decimal';
import type { InvestmentAnalysis, Projection } from './analysis';
import type { DataQuality } from './dataQuality';
import type { Metric } from './result';

export type ComparisonCriterion =
  | 'purchasePrice'
  | 'totalAcquisitionCost'
  | 'pricePerSqm'
  | 'monthlyRent'
  | 'grossYield'
  | 'netYield'
  | 'cashOnCash'
  | 'monthlyCashFlow'
  | 'initialCashInvested'
  | 'paybackYears'
  | 'debtServiceCoverage'
  | 'projectedExitValue'
  | 'irr'
  | 'dataCompleteness'
  | 'sourceReliability';

export type Direction = 'higher_is_better' | 'lower_is_better';

export const CRITERION_DIRECTION: Readonly<Record<ComparisonCriterion, Direction>> = {
  purchasePrice: 'lower_is_better',
  totalAcquisitionCost: 'lower_is_better',
  pricePerSqm: 'lower_is_better',
  monthlyRent: 'higher_is_better',
  grossYield: 'higher_is_better',
  netYield: 'higher_is_better',
  cashOnCash: 'higher_is_better',
  monthlyCashFlow: 'higher_is_better',
  initialCashInvested: 'lower_is_better',
  paybackYears: 'lower_is_better',
  debtServiceCoverage: 'higher_is_better',
  projectedExitValue: 'higher_is_better',
  irr: 'higher_is_better',
  dataCompleteness: 'higher_is_better',
  sourceReliability: 'higher_is_better',
};

export type Weights = Partial<Record<ComparisonCriterion, number>>;

export type PriorityPreset = 'balanced' | 'income' | 'growth' | 'low_capital';

/** Starting weights users can adjust. Values are relative importance, not percentages. */
export const PRIORITY_PRESETS: Readonly<Record<PriorityPreset, Weights>> = {
  balanced: { netYield: 3, cashOnCash: 2, irr: 3, paybackYears: 1, debtServiceCoverage: 1, dataCompleteness: 1, sourceReliability: 1 },
  income: { netYield: 4, monthlyCashFlow: 3, cashOnCash: 3, debtServiceCoverage: 2, dataCompleteness: 1, sourceReliability: 1 },
  growth: { irr: 4, projectedExitValue: 3, pricePerSqm: 1, netYield: 1, dataCompleteness: 1, sourceReliability: 1 },
  low_capital: { initialCashInvested: 4, totalAcquisitionCost: 2, cashOnCash: 2, debtServiceCoverage: 1, dataCompleteness: 1 },
};

export interface ComparisonCandidate {
  readonly id: string;
  readonly analysis: InvestmentAnalysis;
  readonly projection?: Projection;
  readonly dataQuality?: DataQuality;
  /**
   * Units of the comparison currency per 1 unit of this candidate's currency.
   * Omitted when the candidate is already in the comparison currency. null when
   * no exchange rate is available: money criteria are then treated as missing
   * for this candidate rather than compared across currencies.
   */
  readonly moneyFactor?: Decimal | null;
}

/** Criteria measured in money; they are converted with `moneyFactor`. */
export const MONEY_CRITERIA: ReadonlySet<ComparisonCriterion> = new Set<ComparisonCriterion>([
  'purchasePrice',
  'totalAcquisitionCost',
  'pricePerSqm',
  'monthlyRent',
  'monthlyCashFlow',
  'initialCashInvested',
  'projectedExitValue',
]);

export interface CriterionScore {
  readonly criterion: ComparisonCriterion;
  readonly value: Decimal | null;
  /** 0–1 after direction-aware min–max normalisation; null when the value is missing. */
  readonly normalized: Decimal | null;
  readonly weight: number;
}

export interface CandidateScore {
  readonly id: string;
  /** 0–100, or null when no weighted criterion has a value. */
  readonly score: Decimal | null;
  /** Share of total weight for which this candidate had data (0–1). */
  readonly coverage: Decimal;
  readonly breakdown: readonly CriterionScore[];
  /** 1 = highest score. Candidates without a score are ranked last. */
  readonly rank: number;
}

function metricValue(m: Metric<Decimal> | undefined): Decimal | null {
  return m && m.ok ? m.value : null;
}

export function criterionValue(c: ComparisonCandidate, criterion: ComparisonCriterion): Decimal | null {
  const raw = rawCriterionValue(c, criterion);
  if (raw === null || !MONEY_CRITERIA.has(criterion) || c.moneyFactor === undefined) return raw;
  return c.moneyFactor === null ? null : raw.times(c.moneyFactor);
}

function rawCriterionValue(c: ComparisonCandidate, criterion: ComparisonCriterion): Decimal | null {
  const a = c.analysis;
  switch (criterion) {
    case 'purchasePrice':
      return a.acquisition.purchasePrice;
    case 'totalAcquisitionCost':
      return a.acquisition.totalAcquisitionCost;
    case 'pricePerSqm':
      return metricValue(a.metrics.pricePerSqm);
    case 'monthlyRent':
      return a.firstYear.scheduledRent.dividedBy(12);
    case 'grossYield':
      return metricValue(a.metrics.grossRentalYield);
    case 'netYield':
      return metricValue(a.metrics.netRentalYield);
    case 'cashOnCash':
      return metricValue(a.metrics.cashOnCash);
    case 'monthlyCashFlow':
      return a.monthlyCashFlow;
    case 'initialCashInvested':
      return a.initialCashInvested;
    case 'paybackYears':
      return metricValue(a.metrics.paybackYears);
    case 'debtServiceCoverage':
      return metricValue(a.metrics.debtServiceCoverage);
    case 'projectedExitValue':
      return c.projection ? c.projection.exit.salePrice : null;
    case 'irr':
      return c.projection ? metricValue(c.projection.nominal.irr) : null;
    case 'dataCompleteness':
      return c.dataQuality ? c.dataQuality.completeness : null;
    case 'sourceReliability':
      return c.dataQuality ? c.dataQuality.reliability : null;
  }
}

/**
 * Score candidates. Money-denominated criteria are only comparable in one
 * currency: give each candidate in another currency a `moneyFactor`.
 */
export function scoreComparison(candidates: readonly ComparisonCandidate[], weights: Weights): CandidateScore[] {
  const criteria = (Object.keys(weights) as ComparisonCriterion[]).filter((k) => (weights[k] ?? 0) > 0);
  const totalWeight = criteria.reduce((acc, k) => acc + (weights[k] ?? 0), 0);

  const values = new Map<ComparisonCriterion, (Decimal | null)[]>();
  for (const criterion of criteria) values.set(criterion, candidates.map((c) => criterionValue(c, criterion)));

  const scored = candidates.map((c, i) => {
    let weighted = ZERO;
    let usedWeight = 0;
    const breakdown: CriterionScore[] = criteria.map((criterion) => {
      const column = values.get(criterion)!;
      const value = column[i] ?? null;
      const weight = weights[criterion] ?? 0;
      if (value === null) return { criterion, value: null, normalized: null, weight };
      const present = column.filter((v): v is Decimal => v !== null);
      const lo = Decimal.min(...present);
      const hi = Decimal.max(...present);
      let normalized: Decimal;
      if (hi.equals(lo)) normalized = D('0.5');
      else {
        const position = value.minus(lo).dividedBy(hi.minus(lo));
        normalized = CRITERION_DIRECTION[criterion] === 'higher_is_better' ? position : D(1).minus(position);
      }
      weighted = weighted.plus(normalized.times(weight));
      usedWeight += weight;
      return { criterion, value, normalized, weight };
    });
    return {
      id: c.id,
      score: usedWeight > 0 ? weighted.dividedBy(usedWeight).times(100) : null,
      coverage: totalWeight > 0 ? D(usedWeight).dividedBy(totalWeight) : ZERO,
      breakdown,
    };
  });

  const order = [...scored].sort((x, y) => {
    if (x.score === null && y.score === null) return 0;
    if (x.score === null) return 1;
    if (y.score === null) return -1;
    return y.score.comparedTo(x.score);
  });
  return scored.map((s) => ({ ...s, rank: order.indexOf(s) + 1 }));
}
