/**
 * Individual investment metrics. Each function implements exactly one
 * documented formula (see docs/FINANCIAL_FORMULAS.md) and returns a Metric:
 * a value, or an explicit reason why the metric does not exist.
 *
 * All rates and ratios are decimal fractions (0.065 = 6.5%); the
 * presentation layer multiplies by 100 for display.
 */
import { D, Decimal, ZERO, type Numeric } from './decimal';
import { ok, unavailable, type Metric } from './result';

function ratio(numerator: Numeric, denominator: Numeric): Metric<Decimal> {
  const den = D(denominator);
  if (den.isZero()) return unavailable('zero_denominator');
  return ok(D(numerator).dividedBy(den));
}

function positiveRatio(numerator: Numeric, denominator: Numeric): Metric<Decimal> {
  const den = D(denominator);
  if (den.lessThanOrEqualTo(0)) return unavailable('non_positive_denominator');
  return ok(D(numerator).dividedBy(den));
}

/** Gross rental yield = annual scheduled rental income / purchase price. */
export function grossRentalYield(annualScheduledRent: Numeric, purchasePrice: Numeric): Metric<Decimal> {
  return positiveRatio(annualScheduledRent, purchasePrice);
}

/** Effective rental income = annual scheduled rental income × (1 − vacancy rate). */
export function effectiveRentalIncome(annualScheduledRent: Numeric, vacancyRate: Numeric): Decimal {
  return D(annualScheduledRent).times(D(1).minus(D(vacancyRate)));
}

/**
 * Net operating income = effective rental income + other operating income − annual operating expenses.
 * Excludes debt service, income taxes, depreciation and capital expenditure.
 */
export function netOperatingIncome(
  effectiveRent: Numeric,
  otherOperatingIncome: Numeric,
  operatingExpenses: Numeric,
): Decimal {
  return D(effectiveRent).plus(D(otherOperatingIncome)).minus(D(operatingExpenses));
}

/** Net rental yield on acquisition cost = annual NOI / total acquisition cost. */
export function netRentalYield(noi: Numeric, totalAcquisitionCost: Numeric): Metric<Decimal> {
  return positiveRatio(noi, totalAcquisitionCost);
}

/** Capitalization rate = annual NOI / current property market value. */
export function capitalizationRate(noi: Numeric, marketValue: Numeric): Metric<Decimal> {
  return positiveRatio(noi, marketValue);
}

/** Annual pre-tax cash flow = NOI − annual debt service − capital expenditure and reserves. */
export function preTaxCashFlow(noi: Numeric, annualDebtService: Numeric, capexAndReserves: Numeric): Decimal {
  return D(noi).minus(D(annualDebtService)).minus(D(capexAndReserves));
}

/**
 * Cash-on-cash return = annual pre-tax cash flow / initial cash invested.
 * Undefined when nothing (or less than nothing) was invested.
 */
export function cashOnCashReturn(annualCashFlow: Numeric, initialCashInvested: Numeric): Metric<Decimal> {
  return positiveRatio(annualCashFlow, initialCashInvested);
}

/** Loan-to-value = outstanding loan balance / current property value. */
export function loanToValue(loanBalance: Numeric, propertyValue: Numeric): Metric<Decimal> {
  return positiveRatio(loanBalance, propertyValue);
}

/** Debt service coverage ratio = annual NOI / annual debt service. Only exists for leveraged investments. */
export function debtServiceCoverageRatio(noi: Numeric, annualDebtService: Numeric): Metric<Decimal> {
  const ds = D(annualDebtService);
  if (ds.isZero()) return unavailable('no_debt');
  return positiveRatio(noi, ds);
}

/**
 * Simple unleveraged payback period (years) = total acquisition cost / annual NOI.
 * Only finite when NOI is positive.
 */
export function paybackPeriodYears(totalAcquisitionCost: Numeric, noi: Numeric): Metric<Decimal> {
  const n = D(noi);
  if (n.lessThanOrEqualTo(0)) return unavailable('non_positive_noi');
  return ok(D(totalAcquisitionCost).dividedBy(n));
}

/** Price per square meter = price / area. */
export function pricePerSquareMeter(price: Numeric, areaSqm: Numeric): Metric<Decimal> {
  return positiveRatio(price, areaSqm);
}

/**
 * Return on equity (cash basis) = annual pre-tax cash flow / owner equity,
 * where equity = current property value − outstanding loan balance.
 */
export function returnOnEquity(annualCashFlow: Numeric, equity: Numeric): Metric<Decimal> {
  return positiveRatio(annualCashFlow, equity);
}

export interface BreakEvenInputs {
  /** Gross potential rent at 100% occupancy (annual). */
  readonly scheduledRent: Numeric;
  /** Other operating income, assumed independent of occupancy (annual). */
  readonly otherIncome: Numeric;
  /** Operating expenses that do not vary with occupancy (annual). */
  readonly fixedExpenses: Numeric;
  /** Expenses charged as a fraction of collected rent (e.g. a 8% management fee = 0.08). */
  readonly variableExpenseRate: Numeric;
  readonly annualDebtService: Numeric;
  readonly capexAndReserves: Numeric;
}

/**
 * Break-even occupancy: the share of scheduled rent that must be collected
 * for pre-tax cash flow to be exactly zero.
 *
 *   o × R × (1 − v) + I − F − DS − C = 0
 *   o = (F + DS + C − I) / (R × (1 − v))
 *
 * R scheduled rent, v variable expense rate on collected rent, I other income,
 * F fixed expenses, DS debt service, C capex and reserves. A result above 1
 * (100%) means the property cannot break even from rent alone; a result
 * below 0 means it breaks even with no rent at all (reported as 0).
 */
export function breakEvenOccupancy(inputs: BreakEvenInputs): Metric<Decimal> {
  const netRentPerFullOccupancy = D(inputs.scheduledRent).times(D(1).minus(D(inputs.variableExpenseRate)));
  if (netRentPerFullOccupancy.lessThanOrEqualTo(0)) return unavailable('non_positive_denominator');
  const required = D(inputs.fixedExpenses)
    .plus(D(inputs.annualDebtService))
    .plus(D(inputs.capexAndReserves))
    .minus(D(inputs.otherIncome));
  const o = required.dividedBy(netRentPerFullOccupancy);
  return ok(o.isNegative() ? ZERO : o);
}

/**
 * Equity multiple = total cash returned to the investor / total cash invested.
 * Cash invested is the initial investment plus any negative annual cash flow
 * (money the owner had to add); cash returned is every positive flow.
 */
export function equityMultiple(cashFlows: readonly Numeric[]): Metric<Decimal> {
  let invested = ZERO;
  let returned = ZERO;
  for (const cf of cashFlows) {
    const d = D(cf);
    if (d.isNegative()) invested = invested.plus(d.negated());
    else returned = returned.plus(d);
  }
  if (invested.isZero()) return unavailable('non_positive_denominator');
  return ok(returned.dividedBy(invested));
}

/** Plain ratio helper exported for reports (zero denominator → unavailable). */
export { ratio as safeRatio };
