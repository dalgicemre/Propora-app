/**
 * Input model for a property investment analysis, plus runtime validation.
 *
 * Conventions:
 *  - All monetary amounts are in the property's currency (`currency`).
 *  - All rates are decimal fractions: 0.05 means 5%.
 *  - Fixed operating expenses are ANNUAL amounts.
 *  - Optional numbers that are omitted are treated as zero, and the data
 *    quality module reports them as missing, so a zero is never mistaken
 *    for a confirmed fact.
 */
import { z } from 'zod';

import { isCurrencyCode, type CurrencyCode } from './currency';
import { D, isFiniteNumeric, type Decimal, type Numeric } from './decimal';
import type { RateConvention } from './mortgage';

/** What a percentage-based cost is a percentage of. */
export type CostBase =
  | 'purchase_price'
  | 'loan_amount'
  | 'scheduled_rent'
  | 'effective_rent'
  | 'property_value'
  | 'sale_price';

/** A cost entered either as a fixed amount or as a percentage of a base. */
export type CostInput =
  | { readonly kind: 'fixed'; readonly amount: Numeric }
  | { readonly kind: 'percent'; readonly rate: Numeric; readonly base: CostBase };

export interface AcquisitionCosts {
  readonly purchaseTaxes?: CostInput;
  readonly registrationCosts?: CostInput;
  readonly legalFees?: CostInput;
  readonly agentCommission?: CostInput;
  readonly otherAcquisitionCosts?: CostInput;
  /** Initial capital expenditure before letting. */
  readonly renovation?: CostInput;
  readonly furnishing?: CostInput;
}

export interface OperatingExpenses {
  readonly maintenance?: CostInput;
  readonly insurance?: CostInput;
  readonly propertyTax?: CostInput;
  readonly serviceCharges?: CostInput;
  readonly managementFee?: CostInput;
  readonly utilities?: CostInput;
  readonly otherOperatingExpenses?: CostInput;
}

export type AcquisitionCostKey = keyof AcquisitionCosts;
export type OperatingExpenseKey = keyof OperatingExpenses;

export const TRANSACTION_COST_KEYS = [
  'purchaseTaxes',
  'registrationCosts',
  'legalFees',
  'agentCommission',
  'otherAcquisitionCosts',
] as const satisfies readonly AcquisitionCostKey[];

export const INITIAL_CAPEX_KEYS = ['renovation', 'furnishing'] as const satisfies readonly AcquisitionCostKey[];

export const OPERATING_EXPENSE_KEYS = [
  'maintenance',
  'insurance',
  'propertyTax',
  'serviceCharges',
  'managementFee',
  'utilities',
  'otherOperatingExpenses',
] as const satisfies readonly OperatingExpenseKey[];

export interface Financing {
  /** Loan amount, fixed or as a percentage of purchase price (loan-to-value at purchase). */
  readonly loanAmount: CostInput;
  readonly annualInterestRate: Numeric;
  readonly termYears: number;
  readonly interestOnlyYears?: number;
  readonly rateConvention?: RateConvention;
  /** Variable-rate loans are stressed by scenario interest-rate shifts; fixed-rate loans are not. */
  readonly rateType?: 'fixed' | 'variable';
  /** Arrangement, valuation and broker fees paid upfront. */
  readonly fees?: CostInput;
}

export interface Assumptions {
  readonly rentGrowthRate?: Numeric;
  readonly expenseGrowthRate?: Numeric;
  readonly appreciationRate?: Numeric;
  readonly inflationRate?: Numeric;
  /** Required return used to discount cash flows for NPV. NPV is unavailable without it. */
  readonly discountRate?: Numeric;
  readonly holdingPeriodYears?: number;
  /** Costs of selling at exit, usually a percentage of the sale price. */
  readonly sellingCosts?: CostInput;
}

export interface CurrencyContext {
  /** The investor's reporting currency. */
  readonly reportingCurrency: CurrencyCode;
  /** Units of reporting currency per 1 unit of property currency, as supplied by the user or a provider. */
  readonly fxRate?: Numeric;
  readonly fxRateAsOf?: string;
  /**
   * Assumed annual change of the property currency against the reporting
   * currency. −0.10 means the property currency loses 10% a year.
   */
  readonly annualFxChangeRate?: Numeric;
}

export interface InvestmentInputs {
  readonly currency: CurrencyCode;
  readonly purchasePrice: Numeric;
  /** Current market value; when omitted, value-based metrics use the purchase price. */
  readonly currentMarketValue?: Numeric;
  readonly areaSqm?: Numeric;
  readonly monthlyRent: Numeric;
  readonly otherMonthlyIncome?: Numeric;
  readonly vacancyRate?: Numeric;
  readonly acquisition?: AcquisitionCosts;
  readonly operatingExpenses?: OperatingExpenses;
  /** Annual capital expenditure reserve (excluded from NOI, deducted from cash flow). */
  readonly capexReserve?: CostInput;
  readonly financing?: Financing | null;
  readonly assumptions?: Assumptions;
  readonly currencyContext?: CurrencyContext;
}

export const DEFAULT_HOLDING_PERIOD_YEARS = 10;
export const MAX_PROJECTION_YEARS = 50;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Numeric field with an optional domain check. The domain check only runs on
 * values that are valid numbers (zod keeps evaluating refinements after a
 * failed one, so each check must be safe on any input).
 */
function numericField(check?: (d: Decimal) => boolean, message = 'out_of_range') {
  const base = z.union([z.string(), z.number()]).refine(isFiniteNumeric, { message: 'not_a_number' });
  return check ? base.refine((v) => !isFiniteNumeric(v) || check(D(v)), { message }) : base;
}

const nonNegative = numericField((d) => !d.isNegative(), 'must_be_non_negative');
const positive = numericField((d) => d.greaterThan(0), 'must_be_positive');
const fraction = numericField((d) => d.greaterThanOrEqualTo(0) && d.lessThanOrEqualTo(1), 'must_be_between_0_and_1');
/** Growth rates may be negative but must stay above −100%. */
const growthRate = numericField((d) => d.greaterThan(-1) && d.lessThanOrEqualTo(10), 'rate_out_of_range');
const costRate = numericField((d) => d.greaterThanOrEqualTo(0) && d.lessThanOrEqualTo(10), 'rate_out_of_range');
const interestRate = numericField((d) => d.greaterThan(-1) && d.lessThanOrEqualTo(1), 'rate_out_of_range');

const costBase = z.enum([
  'purchase_price',
  'loan_amount',
  'scheduled_rent',
  'effective_rent',
  'property_value',
  'sale_price',
]);

const costInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fixed'), amount: nonNegative }),
  z.object({
    kind: z.literal('percent'),
    rate: costRate,
    base: costBase,
  }),
]);

/** Restrict which bases make sense for a cost group. */
function costWithBases(allowed: readonly z.infer<typeof costBase>[]) {
  return costInput.refine((c) => c.kind === 'fixed' || allowed.includes(c.base), { message: 'invalid_cost_base' });
}

const acquisitionCost = costWithBases(['purchase_price', 'property_value', 'loan_amount']);
const operatingCost = costWithBases(['purchase_price', 'property_value', 'scheduled_rent', 'effective_rent']);

export const investmentInputsSchema = z
  .object({
    currency: z.string().refine(isCurrencyCode, { message: 'invalid_currency' }),
    purchasePrice: positive,
    currentMarketValue: positive.optional(),
    areaSqm: positive.optional(),
    monthlyRent: nonNegative,
    otherMonthlyIncome: nonNegative.optional(),
    vacancyRate: fraction.optional(),
    acquisition: z
      .object({
        purchaseTaxes: acquisitionCost.optional(),
        registrationCosts: acquisitionCost.optional(),
        legalFees: acquisitionCost.optional(),
        agentCommission: acquisitionCost.optional(),
        otherAcquisitionCosts: acquisitionCost.optional(),
        renovation: acquisitionCost.optional(),
        furnishing: acquisitionCost.optional(),
      })
      .optional(),
    operatingExpenses: z
      .object({
        maintenance: operatingCost.optional(),
        insurance: operatingCost.optional(),
        propertyTax: operatingCost.optional(),
        serviceCharges: operatingCost.optional(),
        managementFee: operatingCost.optional(),
        utilities: operatingCost.optional(),
        otherOperatingExpenses: operatingCost.optional(),
      })
      .optional(),
    capexReserve: operatingCost.optional(),
    financing: z
      .object({
        loanAmount: costWithBases(['purchase_price', 'property_value']),
        annualInterestRate: interestRate,
        termYears: z.number().int().min(1).max(50),
        interestOnlyYears: z.number().int().min(0).max(50).optional(),
        rateConvention: z.enum(['nominal_monthly', 'effective_annual']).optional(),
        rateType: z.enum(['fixed', 'variable']).optional(),
        fees: costWithBases(['loan_amount', 'purchase_price']).optional(),
      })
      .refine((f) => (f.interestOnlyYears ?? 0) <= f.termYears, {
        message: 'interest_only_exceeds_term',
        path: ['interestOnlyYears'],
      })
      .nullable()
      .optional(),
    assumptions: z
      .object({
        rentGrowthRate: growthRate.optional(),
        expenseGrowthRate: growthRate.optional(),
        appreciationRate: growthRate.optional(),
        inflationRate: growthRate.optional(),
        discountRate: growthRate.optional(),
        holdingPeriodYears: z.number().int().min(1).max(MAX_PROJECTION_YEARS).optional(),
        sellingCosts: costWithBases(['sale_price']).optional(),
      })
      .optional(),
    currencyContext: z
      .object({
        reportingCurrency: z.string().refine(isCurrencyCode, { message: 'invalid_currency' }),
        fxRate: positive.optional(),
        fxRateAsOf: z.string().optional(),
        annualFxChangeRate: growthRate.optional(),
      })
      .optional(),
  });

export interface ValidationIssue {
  /** Dot-separated path of the offending field, e.g. "financing.termYears". */
  readonly path: string;
  /** Stable machine-readable code, localized by the UI. */
  readonly code: string;
}

export type ValidationResult =
  | { readonly valid: true; readonly inputs: InvestmentInputs }
  | { readonly valid: false; readonly issues: readonly ValidationIssue[] };

function valueAt(root: unknown, path: readonly PropertyKey[]): unknown {
  let node = root;
  for (const key of path) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<PropertyKey, unknown>)[key];
  }
  return node;
}

export function validateInvestmentInputs(raw: unknown): ValidationResult {
  const parsed = investmentInputsSchema.safeParse(raw);
  if (parsed.success) return { valid: true, inputs: parsed.data as InvestmentInputs };
  return {
    valid: false,
    issues: parsed.error.issues.map((issue) => {
      const given = valueAt(raw, issue.path);
      return {
        path: issue.path.map(String).join('.'),
        // A missing value is reported as "required", whatever check it failed.
        code: given === undefined || given === null || given === '' ? 'required' : issue.code === 'custom' ? issue.message : issue.code,
      };
    }),
  };
}
