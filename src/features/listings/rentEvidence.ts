/**
 * Rent estimates from comparable asking rents, and the yields that follow
 * from them.
 *
 * The method is simple on purpose, so it can be explained in one sentence:
 * rental listings in the same neighbourhood, with the same number of
 * bedrooms and (when both state it) a floor area within 25% of the property,
 * from the same kind of source (demo with demo, live with live). With at
 * least three of them, the estimate is the median asking rent per m² times
 * the property's area (or the median rent when an area is missing), and the
 * range is the lowest and highest comparable on the same basis.
 *
 * With fewer than three, there is no estimate: the app says what is missing
 * and asks the user for their own figure. A comparable is never invented and
 * a neighbourhood is never swapped for a different one.
 *
 * Yields come from the finance engine (analyzeInvestment), never from here.
 */
import {
  analyzeInvestment,
  D,
  isCurrencyCode,
  type Decimal,
  type InvestmentAnalysis,
  type InvestmentInputs,
  type Metric,
} from '@/lib/finance';

import { askingPrice, type Listing, type RentalListing } from './types';

export const MIN_COMPARABLES = 3;
/** Floor areas within ±25% count as comparable. */
export const AREA_TOLERANCE = 0.25;

export interface RentComparable {
  readonly rental: RentalListing;
  /** Asking rent per m², when the rental states its area. */
  readonly rentPerSqm?: Decimal;
}

export type MissingEvidence =
  /** The listing does not say which neighbourhood it is in. */
  | 'no_neighborhood'
  /** The listing does not state its bedrooms. */
  | 'no_bedrooms'
  /** Fewer than MIN_COMPARABLES matching asking rents. */
  | 'too_few_comparables';

export interface EvidenceBasis {
  readonly neighborhood?: string;
  readonly bedrooms?: number;
  /** Area range used to pick comparables, when the listing states its area. */
  readonly areaRange?: readonly [Decimal, Decimal];
  readonly sourceKind: Listing['source']['kind'];
}

export type RentEvidence =
  | {
      readonly kind: 'estimate';
      readonly basis: EvidenceBasis;
      readonly comparables: readonly RentComparable[];
      /** `per_sqm`: median rent per m² × area. `median_rent`: median rent (an area was missing). */
      readonly method: 'per_sqm' | 'median_rent';
      readonly monthlyRent: Decimal;
      readonly low: Decimal;
      readonly high: Decimal;
      readonly currency: string;
    }
  | {
      readonly kind: 'insufficient';
      readonly basis: EvidenceBasis;
      readonly comparables: readonly RentComparable[];
      readonly missing: readonly MissingEvidence[];
    };

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

function positive(v?: string): Decimal | undefined {
  if (!v) return undefined;
  try {
    const d = D(v);
    return d.greaterThan(0) ? d : undefined;
  } catch {
    return undefined;
  }
}

function median(values: readonly Decimal[]): Decimal {
  const sorted = [...values].sort((a, b) => a.comparedTo(b));
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? D(0);
  if (sorted.length % 2 === 1) return hi;
  const lo = sorted[mid - 1] ?? hi;
  return lo.plus(hi).dividedBy(2);
}

export function findComparables(listing: Listing, rentals: readonly RentalListing[]): {
  readonly basis: EvidenceBasis;
  readonly comparables: readonly RentComparable[];
} {
  const area = positive(listing.areaSqm);
  const areaRange = area ? ([area.times(1 - AREA_TOLERANCE), area.times(1 + AREA_TOLERANCE)] as const) : undefined;
  const basis: EvidenceBasis = {
    neighborhood: listing.neighborhood,
    bedrooms: listing.bedrooms,
    areaRange,
    sourceKind: listing.source.kind,
  };
  if (!listing.neighborhood || listing.bedrooms === undefined) return { basis, comparables: [] };
  const comparables = rentals
    .filter(
      (r) =>
        r.source.kind === listing.source.kind &&
        r.market === listing.market &&
        r.currency === listing.currency &&
        same(r.neighborhood, listing.neighborhood) &&
        r.bedrooms === listing.bedrooms &&
        positive(r.monthlyRent) !== undefined,
    )
    .filter((r) => {
      const ra = positive(r.areaSqm);
      return !areaRange || !ra || (ra.greaterThanOrEqualTo(areaRange[0]) && ra.lessThanOrEqualTo(areaRange[1]));
    })
    .map((r) => {
      const ra = positive(r.areaSqm);
      return { rental: r, rentPerSqm: ra ? D(r.monthlyRent).dividedBy(ra) : undefined };
    })
    .sort((a, b) => D(a.rental.monthlyRent).comparedTo(D(b.rental.monthlyRent)));
  return { basis, comparables };
}

export function estimateRent(listing: Listing, rentals: readonly RentalListing[]): RentEvidence {
  const { basis, comparables } = findComparables(listing, rentals);
  const missing: MissingEvidence[] = [];
  if (!listing.neighborhood) missing.push('no_neighborhood');
  if (listing.bedrooms === undefined) missing.push('no_bedrooms');
  if (comparables.length < MIN_COMPARABLES) missing.push('too_few_comparables');
  // Comparables share the listing's currency, so a listing without one has none (too_few_comparables).
  const currency = listing.currency;
  if (missing.length || !currency) return { kind: 'insufficient', basis, comparables, missing };

  const area = positive(listing.areaSqm);
  const perSqm = comparables.map((c) => c.rentPerSqm);
  if (area && perSqm.every((v): v is Decimal => v !== undefined)) {
    return {
      kind: 'estimate',
      basis,
      comparables,
      method: 'per_sqm',
      monthlyRent: median(perSqm).times(area).toDecimalPlaces(0),
      low: minOf(perSqm).times(area).toDecimalPlaces(0),
      high: maxOf(perSqm).times(area).toDecimalPlaces(0),
      currency,
    };
  }
  const rents = comparables.map((c) => D(c.rental.monthlyRent));
  return {
    kind: 'estimate',
    basis,
    comparables,
    method: 'median_rent',
    monthlyRent: median(rents).toDecimalPlaces(0),
    low: minOf(rents),
    high: maxOf(rents),
    currency,
  };
}

function minOf(values: readonly Decimal[]): Decimal {
  return values.reduce((a, b) => (b.lessThan(a) ? b : a));
}

function maxOf(values: readonly Decimal[]): Decimal {
  return values.reduce((a, b) => (b.greaterThan(a) ? b : a));
}

/** The user's assumptions behind net yield. Rates are fractions ("0.05" = 5%). */
export interface YieldAssumptions {
  /** Monthly rent to use: the estimate, or the user's own figure. */
  readonly monthlyRent?: string;
  readonly vacancyRate: string;
  /** Annual running costs (maintenance, insurance, tax, fees), as one yearly amount. */
  readonly annualCosts?: string;
  /** Purchase taxes and fees as a share of the price. */
  readonly purchaseCostRate?: string;
}

/** Starting vacancy assumption, the same as a new analysis: 5%, shown and editable. */
export const DEFAULT_VACANCY = '0.05';

export interface YieldBreakdown {
  readonly analysis: InvestmentAnalysis;
  readonly grossYield: Metric<Decimal>;
  /** Unavailable until the user gives running costs: a net yield without costs would overstate the return. */
  readonly netYield: Metric<Decimal> | null;
  readonly annualRent: Decimal;
  readonly vacancyLoss: Decimal;
  readonly runningCosts: Decimal;
  readonly purchaseCosts: Decimal;
  readonly totalCost: Decimal;
  readonly noi: Decimal;
}

/** Gross and net yield for a listing from the finance engine. Undefined when there is no rent to use, or the listing states no price. */
export function listingYields(listing: Listing, a: YieldAssumptions): YieldBreakdown | undefined {
  const rent = positive(a.monthlyRent);
  const asking = askingPrice(listing);
  if (!rent || !asking || !isCurrencyCode(asking.currency)) return undefined;
  const costs = positive(a.annualCosts);
  const purchaseRate = positive(a.purchaseCostRate);
  const inputs: InvestmentInputs = {
    currency: asking.currency,
    purchasePrice: asking.amount,
    areaSqm: positive(listing.areaSqm)?.toString(),
    monthlyRent: rent.toString(),
    vacancyRate: a.vacancyRate,
    operatingExpenses: costs ? { otherOperatingExpenses: { kind: 'fixed', amount: costs.toString() } } : undefined,
    acquisition: purchaseRate
      ? { otherAcquisitionCosts: { kind: 'percent', rate: purchaseRate.toString(), base: 'purchase_price' } }
      : undefined,
    financing: null,
  };
  const analysis = analyzeInvestment(inputs);
  const y = analysis.firstYear;
  return {
    analysis,
    grossYield: analysis.metrics.grossRentalYield,
    netYield: costs ? analysis.metrics.netRentalYield : null,
    annualRent: y.scheduledRent,
    vacancyLoss: y.vacancyLoss,
    runningCosts: y.operatingExpenses,
    purchaseCosts: analysis.acquisition.transactionCosts,
    totalCost: analysis.acquisition.totalAcquisitionCost,
    noi: y.noi,
  };
}
