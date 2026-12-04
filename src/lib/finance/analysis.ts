/**
 * Property investment analysis: the year-one operating snapshot and the
 * multi-year projection with exit, IRR, NPV and equity multiple.
 *
 * Every formula is documented in docs/FINANCIAL_FORMULAS.md. Nothing in this
 * file uses generative AI, randomness, the clock or the network: the same
 * inputs always produce the same outputs.
 */
import { resolveCost, isOccupancyVariable, type CostBases } from './costs';
import { D, Decimal, ONE, TWELVE, ZERO, growthFactor } from './decimal';
import {
  DEFAULT_HOLDING_PERIOD_YEARS,
  INITIAL_CAPEX_KEYS,
  OPERATING_EXPENSE_KEYS,
  TRANSACTION_COST_KEYS,
  type AcquisitionCostKey,
  type InvestmentInputs,
  type OperatingExpenseKey,
} from './inputs';
import { irr, npv } from './irr';
import {
  breakEvenOccupancy,
  capitalizationRate,
  cashOnCashReturn,
  debtServiceCoverageRatio,
  effectiveRentalIncome,
  equityMultiple,
  grossRentalYield,
  loanToValue,
  netOperatingIncome,
  netRentalYield,
  paybackPeriodYears,
  preTaxCashFlow,
  pricePerSquareMeter,
  returnOnEquity,
} from './metrics';
import { amortizationSchedule, loanYearSummary, monthlyPayment, totalInterest, type AmortizationRow } from './mortgage';
import { ok, unavailable, type Metric, type MetricNote } from './result';

export interface AcquisitionBreakdown {
  readonly purchasePrice: Decimal;
  readonly items: Readonly<Record<AcquisitionCostKey, Decimal>>;
  /** Taxes, registration, legal, agent and other acquisition costs. */
  readonly transactionCosts: Decimal;
  /** Renovation and furnishing before letting. */
  readonly initialCapex: Decimal;
  /** Purchase price + transaction costs + initial capex. */
  readonly totalAcquisitionCost: Decimal;
}

export interface FinancingSummary {
  readonly loanAmount: Decimal;
  readonly downPayment: Decimal;
  readonly fees: Decimal;
  readonly monthlyPayment: Decimal;
  readonly firstYearDebtService: Decimal;
  readonly firstYearInterest: Decimal;
  readonly firstYearPrincipal: Decimal;
  readonly totalInterest: Decimal;
  readonly termMonths: number;
  readonly schedule: readonly AmortizationRow[];
}

export interface OperatingYear {
  readonly year: number;
  readonly scheduledRent: Decimal;
  readonly vacancyLoss: Decimal;
  readonly effectiveRent: Decimal;
  readonly otherIncome: Decimal;
  readonly expenseItems: Readonly<Record<OperatingExpenseKey, Decimal>>;
  readonly operatingExpenses: Decimal;
  readonly noi: Decimal;
  readonly capexReserve: Decimal;
  readonly debtService: Decimal;
  readonly interest: Decimal;
  readonly principal: Decimal;
  readonly cashFlow: Decimal;
  /** Property value at the start of the year (basis for value-based costs). */
  readonly openingValue: Decimal;
  /** Property value at the end of the year. */
  readonly closingValue: Decimal;
  readonly closingLoanBalance: Decimal;
  /** closingValue − closingLoanBalance */
  readonly closingEquity: Decimal;
}

export interface FirstYearMetrics {
  readonly grossRentalYield: Metric<Decimal>;
  readonly netRentalYield: Metric<Decimal>;
  readonly capRate: Metric<Decimal>;
  readonly cashOnCash: Metric<Decimal>;
  readonly loanToValue: Metric<Decimal>;
  readonly debtServiceCoverage: Metric<Decimal>;
  readonly paybackYears: Metric<Decimal>;
  readonly breakEvenOccupancy: Metric<Decimal>;
  readonly pricePerSqm: Metric<Decimal>;
  readonly returnOnEquity: Metric<Decimal>;
}

export interface InvestmentAnalysis {
  readonly currency: string;
  readonly valueBasis: 'market_value' | 'purchase_price';
  readonly currentValue: Decimal;
  readonly acquisition: AcquisitionBreakdown;
  readonly financing: FinancingSummary | null;
  /** Down payment + transaction costs + initial capex + financing fees. */
  readonly initialCashInvested: Decimal;
  readonly firstYear: OperatingYear;
  readonly monthlyCashFlow: Decimal;
  readonly metrics: FirstYearMetrics;
}

export interface ExitSummary {
  readonly year: number;
  readonly salePrice: Decimal;
  readonly sellingCosts: Decimal;
  readonly loanRepayment: Decimal;
  /** Sale price − selling costs − loan repayment. */
  readonly netSaleProceeds: Decimal;
}

export interface ReturnSeries {
  /** t = 0 … holding period. t = 0 is the (negative) initial investment. */
  readonly cashFlows: readonly Decimal[];
  readonly irr: Metric<Decimal>;
}

export interface Projection {
  readonly holdingPeriodYears: number;
  readonly years: readonly OperatingYear[];
  readonly exit: ExitSummary;
  /** Nominal equity cash flows in the property currency. */
  readonly nominal: ReturnSeries;
  /** Cash flows deflated by the assumed inflation rate: CF_t / (1 + inflation)^t. */
  readonly real: ReturnSeries;
  /** Cash flows converted to the reporting currency with the assumed FX path. */
  readonly currencyAdjusted: Metric<ReturnSeries & { readonly currency: string }>;
  readonly npv: Metric<Decimal>;
  readonly equityMultiple: Metric<Decimal>;
  /** Sum of all nominal cash flows including the initial investment and the exit. */
  readonly totalProfit: Decimal;
  /** Running total of nominal cash flows; index t covers flows 0 … t. */
  readonly cumulativeCashFlow: readonly Decimal[];
  readonly notes: readonly MetricNote[];
}

// ---------------------------------------------------------------------------

interface Prepared {
  readonly inputs: InvestmentInputs;
  readonly purchasePrice: Decimal;
  readonly currentValue: Decimal;
  readonly valueBasis: 'market_value' | 'purchase_price';
  readonly acquisition: AcquisitionBreakdown;
  readonly financing: FinancingSummary | null;
  readonly initialCashInvested: Decimal;
  readonly vacancy: Decimal;
}

function prepare(inputs: InvestmentInputs): Prepared {
  const purchasePrice = D(inputs.purchasePrice);
  const hasMarketValue = inputs.currentMarketValue !== undefined;
  const currentValue = hasMarketValue ? D(inputs.currentMarketValue!) : purchasePrice;

  const fin = inputs.financing ?? null;
  const loanAmount = fin
    ? resolveCost(fin.loanAmount, { purchase_price: purchasePrice, property_value: currentValue })
    : ZERO;

  const acquisitionBases: CostBases = {
    purchase_price: purchasePrice,
    property_value: currentValue,
    loan_amount: loanAmount,
  };
  const items = {} as Record<AcquisitionCostKey, Decimal>;
  for (const key of [...TRANSACTION_COST_KEYS, ...INITIAL_CAPEX_KEYS]) {
    items[key] = resolveCost(inputs.acquisition?.[key], acquisitionBases);
  }
  const transactionCosts = TRANSACTION_COST_KEYS.reduce<Decimal>((acc, k) => acc.plus(items[k]), ZERO);
  const initialCapex = INITIAL_CAPEX_KEYS.reduce<Decimal>((acc, k) => acc.plus(items[k]), ZERO);
  const acquisition: AcquisitionBreakdown = {
    purchasePrice,
    items,
    transactionCosts,
    initialCapex,
    totalAcquisitionCost: purchasePrice.plus(transactionCosts).plus(initialCapex),
  };

  let financing: FinancingSummary | null = null;
  if (fin && loanAmount.greaterThan(0)) {
    const terms = {
      principal: loanAmount,
      annualRate: fin.annualInterestRate,
      termMonths: fin.termYears * 12,
      interestOnlyMonths: (fin.interestOnlyYears ?? 0) * 12,
      rateConvention: fin.rateConvention,
    };
    const schedule = amortizationSchedule(terms);
    const y1 = loanYearSummary(schedule, 1, loanAmount);
    financing = {
      loanAmount,
      downPayment: purchasePrice.minus(loanAmount),
      fees: resolveCost(fin.fees, { loan_amount: loanAmount, purchase_price: purchasePrice }),
      monthlyPayment: monthlyPayment(terms),
      firstYearDebtService: y1.payment,
      firstYearInterest: y1.interest,
      firstYearPrincipal: y1.principal,
      totalInterest: totalInterest(schedule),
      termMonths: terms.termMonths,
      schedule,
    };
  }

  // Initial cash = down payment + transaction costs + initial capex + financing fees
  //              = total acquisition cost − loan + fees
  const initialCashInvested = acquisition.totalAcquisitionCost
    .minus(financing?.loanAmount ?? ZERO)
    .plus(financing?.fees ?? ZERO);

  return {
    inputs,
    purchasePrice,
    currentValue,
    valueBasis: hasMarketValue ? 'market_value' : 'purchase_price',
    acquisition,
    financing,
    initialCashInvested,
    vacancy: D(inputs.vacancyRate ?? 0),
  };
}

function operatingYear(p: Prepared, year: number): OperatingYear {
  const a = p.inputs.assumptions ?? {};
  const rentGrowth = growthFactor(a.rentGrowthRate ?? 0, year - 1);
  const expenseGrowth = growthFactor(a.expenseGrowthRate ?? 0, year - 1);
  const openingValue = p.currentValue.times(growthFactor(a.appreciationRate ?? 0, year - 1));
  const closingValue = p.currentValue.times(growthFactor(a.appreciationRate ?? 0, year));

  const scheduledRent = D(p.inputs.monthlyRent).times(TWELVE).times(rentGrowth);
  const effectiveRent = effectiveRentalIncome(scheduledRent, p.vacancy);
  const otherIncome = D(p.inputs.otherMonthlyIncome ?? 0).times(TWELVE).times(rentGrowth);

  const bases: CostBases = {
    purchase_price: p.purchasePrice,
    property_value: openingValue,
    scheduled_rent: scheduledRent,
    effective_rent: effectiveRent,
  };
  const expenseItems = {} as Record<OperatingExpenseKey, Decimal>;
  let operatingExpenses = ZERO;
  for (const key of OPERATING_EXPENSE_KEYS) {
    const cost = p.inputs.operatingExpenses?.[key];
    // Fixed annual amounts grow with expense inflation; percentages follow their base.
    const amount = cost?.kind === 'fixed' ? resolveCost(cost, bases).times(expenseGrowth) : resolveCost(cost, bases);
    expenseItems[key] = amount;
    operatingExpenses = operatingExpenses.plus(amount);
  }
  const reserveInput = p.inputs.capexReserve;
  const capexReserve =
    reserveInput?.kind === 'fixed' ? resolveCost(reserveInput, bases).times(expenseGrowth) : resolveCost(reserveInput, bases);

  const noi = netOperatingIncome(effectiveRent, otherIncome, operatingExpenses);
  const loan = p.financing
    ? loanYearSummary(p.financing.schedule, year, p.financing.loanAmount)
    : { payment: ZERO, interest: ZERO, principal: ZERO, endingBalance: ZERO };

  return {
    year,
    scheduledRent,
    vacancyLoss: scheduledRent.minus(effectiveRent),
    effectiveRent,
    otherIncome,
    expenseItems,
    operatingExpenses,
    noi,
    capexReserve,
    debtService: loan.payment,
    interest: loan.interest,
    principal: loan.principal,
    cashFlow: preTaxCashFlow(noi, loan.payment, capexReserve),
    openingValue,
    closingValue,
    closingLoanBalance: loan.endingBalance,
    closingEquity: closingValue.minus(loan.endingBalance),
  };
}

function firstYearMetrics(p: Prepared, y1: OperatingYear): FirstYearMetrics {
  const loanBalance = p.financing?.loanAmount ?? ZERO;
  const valueNote: MetricNote[] = p.valueBasis === 'purchase_price' ? ['basis_purchase_price'] : [];
  const withNotes = (m: Metric<Decimal>): Metric<Decimal> =>
    m.ok && valueNote.length > 0 ? ok(m.value, [...(m.notes ?? []), ...valueNote]) : m;

  // Split expenses into occupancy-variable (percent of collected rent) and fixed parts.
  let variableRate = ZERO;
  let fixedExpenses = ZERO;
  for (const key of OPERATING_EXPENSE_KEYS) {
    const cost = p.inputs.operatingExpenses?.[key];
    if (isOccupancyVariable(cost) && cost?.kind === 'percent') variableRate = variableRate.plus(D(cost.rate));
    else fixedExpenses = fixedExpenses.plus(y1.expenseItems[key]);
  }
  const reserveVariable = isOccupancyVariable(p.inputs.capexReserve) && p.inputs.capexReserve?.kind === 'percent';
  if (reserveVariable && p.inputs.capexReserve?.kind === 'percent') variableRate = variableRate.plus(D(p.inputs.capexReserve.rate));

  const hasDebt = p.financing !== null;
  return {
    grossRentalYield: grossRentalYield(y1.scheduledRent, p.purchasePrice),
    netRentalYield: netRentalYield(y1.noi, p.acquisition.totalAcquisitionCost),
    capRate: withNotes(capitalizationRate(y1.noi, p.currentValue)),
    cashOnCash: cashOnCashReturn(y1.cashFlow, p.initialCashInvested),
    loanToValue: hasDebt ? withNotes(loanToValue(loanBalance, p.currentValue)) : unavailable('no_debt'),
    debtServiceCoverage: debtServiceCoverageRatio(y1.noi, y1.debtService),
    paybackYears: paybackPeriodYears(p.acquisition.totalAcquisitionCost, y1.noi),
    breakEvenOccupancy: breakEvenOccupancy({
      scheduledRent: y1.scheduledRent,
      otherIncome: y1.otherIncome,
      fixedExpenses,
      variableExpenseRate: variableRate,
      annualDebtService: y1.debtService,
      capexAndReserves: reserveVariable ? ZERO : y1.capexReserve,
    }),
    pricePerSqm:
      p.inputs.areaSqm === undefined ? unavailable('missing_input') : pricePerSquareMeter(p.purchasePrice, p.inputs.areaSqm),
    returnOnEquity: withNotes(returnOnEquity(y1.cashFlow, p.currentValue.minus(loanBalance))),
  };
}

/** Year-one operating snapshot and headline metrics. Inputs must be validated first. */
export function analyzeInvestment(inputs: InvestmentInputs): InvestmentAnalysis {
  const p = prepare(inputs);
  const y1 = operatingYear(p, 1);
  return {
    currency: inputs.currency,
    valueBasis: p.valueBasis,
    currentValue: p.currentValue,
    acquisition: p.acquisition,
    financing: p.financing,
    initialCashInvested: p.initialCashInvested,
    firstYear: y1,
    monthlyCashFlow: y1.cashFlow.dividedBy(TWELVE),
    metrics: firstYearMetrics(p, y1),
  };
}

/**
 * Multi-year projection with a sale at the end of the holding period.
 *
 * Equity cash flows: CF_0 = −initial cash invested; CF_t = pre-tax cash flow
 * of year t; the final year also receives net sale proceeds
 * (sale price − selling costs − outstanding loan).
 */
export function projectInvestment(inputs: InvestmentInputs, holdingPeriodYears?: number): Projection {
  const p = prepare(inputs);
  const a = inputs.assumptions ?? {};
  const horizon = holdingPeriodYears ?? a.holdingPeriodYears ?? DEFAULT_HOLDING_PERIOD_YEARS;
  if (!Number.isInteger(horizon) || horizon < 1) throw new RangeError('Holding period must be a positive whole number of years');

  const years: OperatingYear[] = [];
  for (let y = 1; y <= horizon; y++) years.push(operatingYear(p, y));
  const last = years[years.length - 1]!;

  const salePrice = last.closingValue;
  const sellingCosts = resolveCost(a.sellingCosts, { sale_price: salePrice });
  const loanRepayment = last.closingLoanBalance;
  const exit: ExitSummary = {
    year: horizon,
    salePrice,
    sellingCosts,
    loanRepayment,
    netSaleProceeds: salePrice.minus(sellingCosts).minus(loanRepayment),
  };

  const nominalFlows: Decimal[] = [p.initialCashInvested.negated()];
  years.forEach((y, i) => nominalFlows.push(i === years.length - 1 ? y.cashFlow.plus(exit.netSaleProceeds) : y.cashFlow));

  const inflation = D(a.inflationRate ?? 0);
  const realFlows = nominalFlows.map((cf, t) => cf.dividedBy(growthFactor(inflation, t)));

  let currencyAdjusted: Projection['currencyAdjusted'];
  const ctx = inputs.currencyContext;
  if (!ctx || ctx.reportingCurrency.toUpperCase() === inputs.currency.toUpperCase()) {
    currencyAdjusted = ok({ currency: inputs.currency, cashFlows: nominalFlows, irr: irr(nominalFlows) });
  } else if (ctx.fxRate === undefined) {
    currencyAdjusted = unavailable('missing_fx_rate', `${inputs.currency}/${ctx.reportingCurrency}`);
  } else {
    const fx0 = D(ctx.fxRate);
    const fxChange = D(ctx.annualFxChangeRate ?? 0);
    const converted = nominalFlows.map((cf, t) => cf.times(fx0).times(growthFactor(fxChange, t)));
    currencyAdjusted = ok({ currency: ctx.reportingCurrency, cashFlows: converted, irr: irr(converted) });
  }

  const cumulative: Decimal[] = [];
  nominalFlows.reduce<Decimal>((acc, cf) => {
    const next = acc.plus(cf);
    cumulative.push(next);
    return next;
  }, ZERO);

  const notes: MetricNote[] = [];
  if (p.financing && p.financing.termMonths < horizon * 12) notes.push('loan_repaid_during_projection');
  if (p.initialCashInvested.lessThanOrEqualTo(0)) notes.push('fully_financed');

  return {
    holdingPeriodYears: horizon,
    years,
    exit,
    nominal: { cashFlows: nominalFlows, irr: irr(nominalFlows) },
    real: { cashFlows: realFlows, irr: irr(realFlows) },
    currencyAdjusted,
    npv: a.discountRate === undefined ? unavailable('missing_input', 'discountRate') : ok(npv(a.discountRate, nominalFlows)),
    equityMultiple: equityMultiple(nominalFlows),
    totalProfit: cumulative[cumulative.length - 1] ?? ZERO,
    cumulativeCashFlow: cumulative,
    notes,
  };
}

/** Standard projection horizons offered in the product. */
export const PROJECTION_HORIZONS = [1, 5, 10, 20, 30] as const;

export function projectHorizons(
  inputs: InvestmentInputs,
  horizons: readonly number[] = PROJECTION_HORIZONS,
): ReadonlyMap<number, Projection> {
  return new Map(horizons.map((h) => [h, projectInvestment(inputs, h)]));
}

/** Real rate implied by a nominal rate and inflation: (1 + nominal) / (1 + inflation) − 1. */
export function realRate(nominal: Decimal, inflation: Decimal): Decimal {
  return ONE.plus(nominal).dividedBy(ONE.plus(inflation)).minus(ONE);
}
