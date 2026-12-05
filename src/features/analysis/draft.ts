/**
 * Editable form model for an investment analysis, and its conversion to and
 * from the engine's InvestmentInputs and the stored SavedAnalysis.
 *
 * Numbers are kept as canonical decimal strings ("0.065", "250000") exactly as
 * NumberField produces them; empty fields are undefined. Validation is done by
 * the engine's schema (validateInvestmentInputs), so the form and the engine
 * can never disagree about what is valid.
 */
import { create } from 'zustand';

import type { ListingOrigin, OpportunityStatus, PropertyType, SavedAnalysis } from '@/domain/types';
import type { NewRecord } from '@/data/repository';
import {
  fxRateBetween,
  OPERATING_EXPENSE_KEYS,
  TRANSACTION_COST_KEYS,
  INITIAL_CAPEX_KEYS,
  validateInvestmentInputs,
  type AcquisitionCostKey,
  type AcquisitionCosts,
  type CostBase,
  type CostInput,
  type FxRate,
  type InvestmentInputs,
  type OperatingExpenseKey,
  type OperatingExpenses,
  type PriceKind,
  type Provenance,
  type QualityField,
  type ValidationIssue,
} from '@/lib/finance';

export const ACQUISITION_KEYS: readonly AcquisitionCostKey[] = [...TRANSACTION_COST_KEYS, ...INITIAL_CAPEX_KEYS];
export const OPERATING_KEYS: readonly OperatingExpenseKey[] = OPERATING_EXPENSE_KEYS;

export interface CostDraft {
  readonly mode: 'fixed' | 'percent';
  readonly value?: string;
  /** Base used in percent mode. */
  readonly base: CostBase;
}

export interface AnalysisDraft {
  readonly id?: string;
  readonly name: string;
  readonly propertyType: PropertyType;
  readonly country?: string;
  readonly city?: string;
  readonly neighborhood?: string;
  readonly address?: string;
  readonly listingUrl?: string;
  readonly rooms?: string;
  readonly buildingYear?: string;
  readonly priceKind: PriceKind;
  readonly status: OpportunityStatus;
  readonly notes?: string;
  readonly provenance: Partial<Record<QualityField, Provenance>>;
  readonly currency: string;
  readonly purchasePrice?: string;
  readonly currentMarketValue?: string;
  readonly areaSqm?: string;
  readonly monthlyRent?: string;
  readonly otherMonthlyIncome?: string;
  readonly vacancyRate?: string;
  readonly acquisition: Readonly<Record<AcquisitionCostKey, CostDraft>>;
  readonly operating: Readonly<Record<OperatingExpenseKey, CostDraft>>;
  readonly capexReserve: CostDraft;
  readonly useLoan: boolean;
  readonly loan: {
    readonly amount: CostDraft;
    readonly rate?: string;
    readonly termYears?: string;
    readonly interestOnlyYears?: string;
    readonly rateType: 'fixed' | 'variable';
    readonly fees: CostDraft;
  };
  readonly assumptions: {
    readonly rentGrowthRate?: string;
    readonly expenseGrowthRate?: string;
    readonly appreciationRate?: string;
    readonly inflationRate?: string;
    readonly discountRate?: string;
    readonly holdingPeriodYears?: string;
    readonly sellingCosts: CostDraft;
  };
  readonly reportingCurrency: string;
  readonly fxRate?: string;
  readonly fxChange?: string;
  readonly listingOrigin?: ListingOrigin;
  readonly isDemo?: boolean;
}

/** Percentage base offered for each cost in percent mode. */
export const ACQUISITION_BASE: Readonly<Record<AcquisitionCostKey, CostBase>> = {
  purchaseTaxes: 'purchase_price',
  registrationCosts: 'purchase_price',
  legalFees: 'purchase_price',
  agentCommission: 'purchase_price',
  otherAcquisitionCosts: 'purchase_price',
  renovation: 'purchase_price',
  furnishing: 'purchase_price',
};

export const OPERATING_BASE: Readonly<Record<OperatingExpenseKey, CostBase>> = {
  maintenance: 'effective_rent',
  insurance: 'property_value',
  propertyTax: 'property_value',
  serviceCharges: 'scheduled_rent',
  managementFee: 'effective_rent',
  utilities: 'scheduled_rent',
  otherOperatingExpenses: 'effective_rent',
};

const PERCENT_BY_DEFAULT = new Set<string>(['purchaseTaxes', 'agentCommission', 'maintenance', 'managementFee']);

function emptyCost(key: string, base: CostBase): CostDraft {
  return { mode: PERCENT_BY_DEFAULT.has(key) ? 'percent' : 'fixed', base };
}

/**
 * Fills in the exchange rate from the user's own saved rates when the draft is
 * cross-currency and no rate has been entered. Never invents a rate.
 */
export function withUserFxRate(d: AnalysisDraft, rates: readonly FxRate[]): AnalysisDraft {
  if (d.currency === d.reportingCurrency || d.fxRate !== undefined) return d;
  const rate = fxRateBetween(d.currency, d.reportingCurrency, rates);
  return rate.ok ? { ...d, fxRate: rate.value.toDecimalPlaces(6).toString() } : d;
}

/**
 * A new draft. Growth assumptions start at 2% and vacancy at 5%, tagged as
 * assumptions; the form tells the user to adjust them to the market.
 */
export function newDraft(args: { currency: string; reportingCurrency: string; country?: string }): AnalysisDraft {
  return {
    name: '',
    propertyType: 'apartment',
    country: args.country,
    priceKind: 'asking',
    status: 'discovered',
    provenance: { vacancyRate: 'assumption' },
    currency: args.currency,
    vacancyRate: '0.05',
    acquisition: Object.fromEntries(ACQUISITION_KEYS.map((k) => [k, emptyCost(k, ACQUISITION_BASE[k])])) as Record<
      AcquisitionCostKey,
      CostDraft
    >,
    operating: Object.fromEntries(OPERATING_KEYS.map((k) => [k, emptyCost(k, OPERATING_BASE[k])])) as Record<
      OperatingExpenseKey,
      CostDraft
    >,
    capexReserve: { mode: 'percent', base: 'scheduled_rent' },
    useLoan: false,
    loan: {
      amount: { mode: 'percent', value: '0.7', base: 'purchase_price' },
      rate: undefined,
      termYears: '25',
      rateType: 'fixed',
      fees: { mode: 'fixed', base: 'loan_amount' },
    },
    assumptions: {
      rentGrowthRate: '0.02',
      expenseGrowthRate: '0.02',
      appreciationRate: '0.02',
      inflationRate: '0.02',
      holdingPeriodYears: '10',
      sellingCosts: { mode: 'percent', value: '0.03', base: 'sale_price' },
    },
    reportingCurrency: args.reportingCurrency,
  };
}

function toCost(c: CostDraft): CostInput | undefined {
  if (c.value === undefined || c.value === '') return undefined;
  return c.mode === 'fixed' ? { kind: 'fixed', amount: c.value } : { kind: 'percent', rate: c.value, base: c.base };
}

function fromCost(c: CostInput | undefined, fallbackBase: CostBase, key = ''): CostDraft {
  if (!c) return emptyCost(key, fallbackBase);
  return c.kind === 'fixed'
    ? { mode: 'fixed', value: String(c.amount), base: fallbackBase }
    : { mode: 'percent', value: String(c.rate), base: c.base };
}

function int(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : Number.NaN;
}

function compact<T extends object>(obj: T): T | undefined {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}

/** The draft's purchase and running costs as engine inputs (for cost templates). */
export function draftCosts(d: AnalysisDraft): { acquisition: AcquisitionCosts; operatingExpenses: OperatingExpenses } {
  return {
    acquisition: compact(Object.fromEntries(ACQUISITION_KEYS.map((k) => [k, toCost(d.acquisition[k])]))) ?? {},
    operatingExpenses: compact(Object.fromEntries(OPERATING_KEYS.map((k) => [k, toCost(d.operating[k])]))) ?? {},
  };
}

/** Raw inputs for validation; may be invalid. */
export function draftToRawInputs(d: AnalysisDraft): Record<string, unknown> {
  const acquisition = compact(Object.fromEntries(ACQUISITION_KEYS.map((k) => [k, toCost(d.acquisition[k])])));
  const operatingExpenses = compact(Object.fromEntries(OPERATING_KEYS.map((k) => [k, toCost(d.operating[k])])));
  const crossCurrency = d.reportingCurrency && d.reportingCurrency !== d.currency;
  return {
    currency: d.currency,
    purchasePrice: d.purchasePrice,
    currentMarketValue: d.currentMarketValue,
    areaSqm: d.areaSqm,
    monthlyRent: d.monthlyRent,
    otherMonthlyIncome: d.otherMonthlyIncome,
    vacancyRate: d.vacancyRate,
    acquisition,
    operatingExpenses,
    capexReserve: toCost(d.capexReserve),
    financing: d.useLoan
      ? {
          loanAmount: toCost(d.loan.amount),
          annualInterestRate: d.loan.rate,
          termYears: int(d.loan.termYears),
          interestOnlyYears: int(d.loan.interestOnlyYears),
          rateType: d.loan.rateType,
          fees: toCost(d.loan.fees),
        }
      : null,
    assumptions: compact({
      rentGrowthRate: d.assumptions.rentGrowthRate,
      expenseGrowthRate: d.assumptions.expenseGrowthRate,
      appreciationRate: d.assumptions.appreciationRate,
      inflationRate: d.assumptions.inflationRate,
      discountRate: d.assumptions.discountRate,
      holdingPeriodYears: int(d.assumptions.holdingPeriodYears),
      sellingCosts: toCost(d.assumptions.sellingCosts),
    }),
    currencyContext: crossCurrency
      ? compact({
          reportingCurrency: d.reportingCurrency,
          fxRate: d.fxRate,
          annualFxChangeRate: d.fxChange,
        })
      : undefined,
  };
}

export type DraftValidation =
  | { readonly valid: true; readonly inputs: InvestmentInputs }
  | { readonly valid: false; readonly errors: Readonly<Record<string, string>> };

/** Validates a draft. Errors are keyed by input path, e.g. "financing.termYears". */
export function validateDraft(d: AnalysisDraft): DraftValidation {
  const result = validateInvestmentInputs(draftToRawInputs(d));
  if (result.valid) return result;
  const errors: Record<string, string> = {};
  for (const issue of result.issues) errors[normalizePath(issue)] ??= normalizeCode(issue);
  return { valid: false, errors };
}

/** Collapse cost sub-paths ("acquisition.purchaseTaxes.rate") to the field path. */
function normalizePath(issue: ValidationIssue): string {
  return issue.path.replace(/\.(amount|rate|base|kind)$/, '');
}

function normalizeCode(issue: ValidationIssue): string {
  // zod reports a missing required value as invalid_type.
  return issue.code === 'invalid_type' ? 'required' : issue.code;
}

function str(v: unknown): string | undefined {
  return v === undefined || v === null ? undefined : String(v);
}

export function draftFromAnalysis(a: SavedAnalysis, reportingCurrency: string): AnalysisDraft {
  const i = a.inputs;
  const base = newDraft({ currency: i.currency, reportingCurrency });
  return {
    ...base,
    id: a.id,
    name: a.name,
    propertyType: a.propertyType,
    country: a.country,
    city: a.city,
    neighborhood: a.neighborhood,
    address: a.address,
    listingUrl: a.listingUrl,
    rooms: str(a.rooms),
    buildingYear: str(a.buildingYear),
    priceKind: a.priceKind,
    status: a.status,
    notes: a.notes,
    provenance: a.provenance,
    purchasePrice: str(i.purchasePrice),
    currentMarketValue: str(i.currentMarketValue),
    areaSqm: str(i.areaSqm),
    monthlyRent: str(i.monthlyRent),
    otherMonthlyIncome: str(i.otherMonthlyIncome),
    vacancyRate: str(i.vacancyRate),
    acquisition: Object.fromEntries(
      ACQUISITION_KEYS.map((k) => [k, fromCost(i.acquisition?.[k], ACQUISITION_BASE[k], k)]),
    ) as Record<AcquisitionCostKey, CostDraft>,
    operating: Object.fromEntries(OPERATING_KEYS.map((k) => [k, fromCost(i.operatingExpenses?.[k], OPERATING_BASE[k], k)])) as Record<
      OperatingExpenseKey,
      CostDraft
    >,
    capexReserve: fromCost(i.capexReserve, 'scheduled_rent'),
    useLoan: !!i.financing,
    loan: i.financing
      ? {
          amount: fromCost(i.financing.loanAmount, 'purchase_price'),
          rate: str(i.financing.annualInterestRate),
          termYears: str(i.financing.termYears),
          interestOnlyYears: str(i.financing.interestOnlyYears),
          rateType: i.financing.rateType ?? 'fixed',
          fees: fromCost(i.financing.fees, 'loan_amount'),
        }
      : base.loan,
    assumptions: {
      rentGrowthRate: str(i.assumptions?.rentGrowthRate),
      expenseGrowthRate: str(i.assumptions?.expenseGrowthRate),
      appreciationRate: str(i.assumptions?.appreciationRate),
      inflationRate: str(i.assumptions?.inflationRate),
      discountRate: str(i.assumptions?.discountRate),
      holdingPeriodYears: str(i.assumptions?.holdingPeriodYears),
      sellingCosts: fromCost(i.assumptions?.sellingCosts, 'sale_price'),
    },
    reportingCurrency: i.currencyContext?.reportingCurrency ?? reportingCurrency,
    fxRate: str(i.currencyContext?.fxRate),
    fxChange: str(i.currencyContext?.annualFxChangeRate),
    listingOrigin: a.listingOrigin,
    isDemo: a.isDemo,
  };
}

/** A record ready to save. `inputs` must already be validated. */
export function draftToRecord(d: AnalysisDraft, inputs: InvestmentInputs, fallbackName: string): NewRecord<SavedAnalysis> {
  const optionalInt = (v?: string) => (v ? Number.parseInt(v, 10) : undefined);
  return {
    id: d.id,
    name: d.name.trim() || fallbackName,
    propertyType: d.propertyType,
    country: d.country,
    city: d.city?.trim() || undefined,
    neighborhood: d.neighborhood?.trim() || undefined,
    address: d.address?.trim() || undefined,
    listingUrl: d.listingUrl?.trim() || undefined,
    rooms: optionalInt(d.rooms),
    buildingYear: optionalInt(d.buildingYear),
    priceKind: d.priceKind,
    inputs,
    provenance: d.provenance,
    status: d.status,
    notes: d.notes?.trim() || undefined,
    listingOrigin: d.listingOrigin,
  };
}

/**
 * The analysis being edited or previewed. Kept in memory only, so an unsaved
 * preview can be shown before the user decides to save it.
 */
interface DraftState {
  readonly draft: AnalysisDraft | null;
  setDraft(draft: AnalysisDraft | null): void;
}

export const useAnalysisDraft = create<DraftState>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
}));
