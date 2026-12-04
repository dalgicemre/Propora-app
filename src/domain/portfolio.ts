/**
 * Portfolio aggregation from the user's own records. Pure and deterministic:
 * "today" is passed in, and currency conversion only uses rates the user (or
 * a named provider) supplied. A property whose currency cannot be converted is
 * excluded from totals and reported, never converted at a guessed rate.
 *
 * Co-ownership: all amounts, including the mortgage, are multiplied by the
 * user's ownership share.
 */
import {
  amortizationSchedule,
  convert,
  D,
  remainingBalance,
  ZERO,
  type Decimal,
  type FxRate,
  type Metric,
} from '@/lib/finance';
import { ok, unavailable } from '@/lib/finance/result';

import type { IsoDate, Property, Transaction, Valuation } from './types';

export interface PropertyPosition {
  readonly property: Property;
  readonly share: Decimal;
  /** In the property currency, already multiplied by the ownership share. */
  readonly marketValue: Decimal;
  readonly valueBasis: 'valuation' | 'purchase_price';
  readonly latestValuation?: Valuation;
  readonly acquisitionCost: Decimal;
  readonly loanBalance: Decimal;
  readonly equity: Decimal;
  readonly monthlyRent: Decimal;
  readonly monthlyOperatingExpenses: Decimal;
  readonly monthlyDebtService: Decimal;
  readonly monthlyNetCashFlow: Decimal;
  readonly annualNoi: Decimal;
  /** Value change since purchase (or since the first valuation). */
  readonly unrealizedGain: Decimal;
}

export interface Allocation {
  readonly key: string;
  readonly value: Decimal;
  readonly share: Decimal;
}

export interface PortfolioSummary {
  readonly reportingCurrency: string;
  readonly propertyCount: number;
  readonly positions: readonly PropertyPosition[];
  readonly totalMarketValue: Decimal;
  readonly totalAcquisitionCost: Decimal;
  /** Purchase prices times ownership share, converted; the base for value change. */
  readonly totalPurchasePrice: Decimal;
  readonly totalLoanBalance: Decimal;
  readonly totalEquity: Decimal;
  readonly monthlyRentalIncome: Decimal;
  readonly monthlyNetCashFlow: Decimal;
  readonly annualNoi: Decimal;
  readonly grossYield: Metric<Decimal>;
  readonly netYield: Metric<Decimal>;
  readonly loanToValue: Metric<Decimal>;
  /** Let properties / rentable properties (owner-occupied excluded). */
  readonly occupancy: Metric<Decimal>;
  readonly byCountry: readonly Allocation[];
  readonly byCurrency: readonly Allocation[];
  /** Currencies with no exchange rate to the reporting currency. */
  readonly unconvertedCurrencies: readonly string[];
  readonly includesPurchasePriceBasis: boolean;
}

/** Whole monthly payments made between the loan start date and `today`. */
export function paymentsMade(startDate: IsoDate, today: IsoDate): number {
  const [sy, sm, sd] = startDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  let months = (ty - sy) * 12 + (tm - sm);
  if (td < sd) months -= 1;
  return Math.max(0, months);
}

export function latestValuation(valuations: readonly Valuation[], propertyId: string, asOf?: IsoDate): Valuation | undefined {
  return valuations
    .filter((v) => v.propertyId === propertyId && (asOf === undefined || v.valuedOn <= asOf))
    .sort((a, b) => (a.valuedOn === b.valuedOn ? a.createdAt.localeCompare(b.createdAt) : a.valuedOn.localeCompare(b.valuedOn)))
    .at(-1);
}

export function positionFor(property: Property, valuations: readonly Valuation[], today: IsoDate): PropertyPosition {
  const share = D(property.ownershipShare);
  const latest = latestValuation(valuations, property.id, today);
  const grossValue = latest ? D(latest.value) : D(property.purchasePrice);
  const marketValue = grossValue.times(share);
  const acquisitionCost = D(property.purchasePrice).plus(D(property.acquisitionCosts ?? 0)).times(share);

  let loanBalance = ZERO;
  let monthlyDebtService = ZERO;
  const m = property.mortgage;
  if (m && D(m.originalPrincipal).greaterThan(0)) {
    const schedule = amortizationSchedule({
      principal: m.originalPrincipal,
      annualRate: m.annualRate,
      termMonths: m.termYears * 12,
      interestOnlyMonths: (m.interestOnlyYears ?? 0) * 12,
    });
    const made = paymentsMade(m.startDate, today);
    loanBalance = remainingBalance(schedule, made, m.originalPrincipal).times(share);
    const next = schedule[made];
    monthlyDebtService = next ? next.payment.times(share) : ZERO;
  }

  const rented = property.occupancy === 'let';
  const monthlyRent = rented ? D(property.monthlyRent ?? 0).times(share) : ZERO;
  const monthlyOperatingExpenses = D(property.monthlyOperatingExpenses ?? 0).times(share);
  return {
    property,
    share,
    marketValue,
    valueBasis: latest ? 'valuation' : 'purchase_price',
    latestValuation: latest,
    acquisitionCost,
    loanBalance,
    equity: marketValue.minus(loanBalance),
    monthlyRent,
    monthlyOperatingExpenses,
    monthlyDebtService,
    monthlyNetCashFlow: monthlyRent.minus(monthlyOperatingExpenses).minus(monthlyDebtService),
    annualNoi: monthlyRent.minus(monthlyOperatingExpenses).times(12),
    unrealizedGain: marketValue.minus(D(property.purchasePrice).times(share)),
  };
}

function allocate(entries: Map<string, Decimal>, total: Decimal): Allocation[] {
  return [...entries.entries()]
    .map(([key, value]) => ({ key, value, share: total.isZero() ? ZERO : value.dividedBy(total) }))
    .sort((a, b) => b.value.comparedTo(a.value));
}

export function summarizePortfolio(args: {
  properties: readonly Property[];
  valuations: readonly Valuation[];
  fxRates: readonly FxRate[];
  reportingCurrency: string;
  today: IsoDate;
}): PortfolioSummary {
  const { properties, valuations, fxRates, reportingCurrency, today } = args;
  const positions = properties.map((p) => positionFor(p, valuations, today));

  const totals = {
    value: ZERO,
    cost: ZERO,
    loan: ZERO,
    rent: ZERO,
    cash: ZERO,
    noi: ZERO,
    purchase: ZERO,
  };
  const byCountry = new Map<string, Decimal>();
  const byCurrency = new Map<string, Decimal>();
  const unconverted = new Set<string>();
  let rentable = 0;
  let let_ = 0;

  for (const pos of positions) {
    const currency = pos.property.currency;
    const fx = convert(1, currency, reportingCurrency, fxRates);
    if (!fx.ok) {
      unconverted.add(currency);
      continue;
    }
    const rate = fx.value;
    totals.value = totals.value.plus(pos.marketValue.times(rate));
    totals.cost = totals.cost.plus(pos.acquisitionCost.times(rate));
    totals.loan = totals.loan.plus(pos.loanBalance.times(rate));
    totals.rent = totals.rent.plus(pos.monthlyRent.times(rate));
    totals.cash = totals.cash.plus(pos.monthlyNetCashFlow.times(rate));
    totals.noi = totals.noi.plus(pos.annualNoi.times(rate));
    totals.purchase = totals.purchase.plus(D(pos.property.purchasePrice).times(pos.share).times(rate));
    const country = pos.property.country;
    byCountry.set(country, (byCountry.get(country) ?? ZERO).plus(pos.marketValue.times(rate)));
    byCurrency.set(currency, (byCurrency.get(currency) ?? ZERO).plus(pos.marketValue.times(rate)));
    if (pos.property.occupancy !== 'owner_occupied') {
      rentable++;
      if (pos.property.occupancy === 'let') let_++;
    }
  }

  const annualRent = totals.rent.times(12);
  return {
    reportingCurrency,
    propertyCount: properties.length,
    positions,
    totalMarketValue: totals.value,
    totalAcquisitionCost: totals.cost,
    totalPurchasePrice: totals.purchase,
    totalLoanBalance: totals.loan,
    totalEquity: totals.value.minus(totals.loan),
    monthlyRentalIncome: totals.rent,
    monthlyNetCashFlow: totals.cash,
    annualNoi: totals.noi,
    grossYield: totals.purchase.greaterThan(0) ? ok(annualRent.dividedBy(totals.purchase)) : unavailable('missing_input'),
    netYield: totals.cost.greaterThan(0) ? ok(totals.noi.dividedBy(totals.cost)) : unavailable('missing_input'),
    loanToValue: totals.loan.isZero()
      ? unavailable('no_debt')
      : totals.value.greaterThan(0)
        ? ok(totals.loan.dividedBy(totals.value))
        : unavailable('non_positive_denominator'),
    occupancy: rentable > 0 ? ok(D(let_).dividedBy(rentable)) : unavailable('missing_input'),
    byCountry: allocate(byCountry, totals.value),
    byCurrency: allocate(byCurrency, totals.value),
    unconvertedCurrencies: [...unconverted].sort(),
    includesPurchasePriceBasis: positions.some((p) => p.valueBasis === 'purchase_price'),
  };
}

export interface ValuePoint {
  readonly date: IsoDate;
  readonly value: Decimal;
}

/**
 * Portfolio value at every date on which a property was bought or valued,
 * in the reporting currency. Properties without a convertible currency are
 * skipped (and reported by summarizePortfolio).
 */
export function valueHistory(args: {
  properties: readonly Property[];
  valuations: readonly Valuation[];
  fxRates: readonly FxRate[];
  reportingCurrency: string;
  today: IsoDate;
}): ValuePoint[] {
  const { properties, valuations, fxRates, reportingCurrency, today } = args;
  const dates = new Set<IsoDate>();
  for (const p of properties) if (p.purchaseDate) dates.add(p.purchaseDate);
  for (const v of valuations) if (v.valuedOn <= today) dates.add(v.valuedOn);
  dates.add(today);

  return [...dates].sort().map((date) => {
    let total = ZERO;
    for (const p of properties) {
      if (p.purchaseDate && p.purchaseDate > date) continue;
      const fx = convert(1, p.currency, reportingCurrency, fxRates);
      if (!fx.ok) continue;
      const latest = latestValuation(valuations, p.id, date);
      const value = latest ? D(latest.value) : D(p.purchasePrice);
      total = total.plus(value.times(D(p.ownershipShare)).times(fx.value));
    }
    return { date, value: total };
  });
}

export interface UpcomingItem {
  readonly propertyId: string;
  readonly propertyName: string;
  readonly kind: 'rent_due' | 'mortgage_payment';
  readonly dueOn: IsoDate;
  readonly amount: Decimal;
  readonly currency: string;
}

function nextMonthlyDate(dayOfMonth: number, today: IsoDate): IsoDate {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  let year = y;
  let month = m;
  if (d > dayOfMonth) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dayOfMonth, daysInMonth);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Next rent due dates and mortgage payments, from the user's own records. */
export function upcomingItems(positions: readonly PropertyPosition[], today: IsoDate): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  for (const pos of positions) {
    const p = pos.property;
    if (p.occupancy === 'let' && p.rentDueDay && pos.monthlyRent.greaterThan(0)) {
      items.push({
        propertyId: p.id,
        propertyName: p.name,
        kind: 'rent_due',
        dueOn: nextMonthlyDate(p.rentDueDay, today),
        amount: pos.monthlyRent,
        currency: p.currency,
      });
    }
    if (p.mortgage && pos.monthlyDebtService.greaterThan(0)) {
      const day = Number(p.mortgage.startDate.split('-')[2]);
      items.push({
        propertyId: p.id,
        propertyName: p.name,
        kind: 'mortgage_payment',
        dueOn: nextMonthlyDate(day, today),
        amount: pos.monthlyDebtService,
        currency: p.currency,
      });
    }
  }
  return items.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** Income, expenses and net for transactions within [from, to]. Mortgage payments and renovation are excluded from NOI. */
export function transactionTotals(transactions: readonly Transaction[], from: IsoDate, to: IsoDate) {
  let income = ZERO;
  let expenses = ZERO;
  let operatingExpenses = ZERO;
  for (const t of transactions) {
    if (t.occurredOn < from || t.occurredOn > to) continue;
    const amount = D(t.amount);
    if (t.direction === 'income') income = income.plus(amount);
    else {
      expenses = expenses.plus(amount);
      if (t.category !== 'mortgage_payment' && t.category !== 'renovation') operatingExpenses = operatingExpenses.plus(amount);
    }
  }
  return { income, expenses, net: income.minus(expenses), noi: income.minus(operatingExpenses) };
}
