/**
 * Property form state and validation. Pure, so it can be unit-tested without
 * rendering. Numbers are kept as canonical decimal strings, as typed.
 */
import type { NewRecord } from '@/data/repository';
import { defaultCurrencyForCountry } from '@/domain/reference';
import type { Mortgage, OccupancyStatus, Property, PropertyType } from '@/domain/types';
import { D, isCurrencyCode, type PriceKind, type ValuationKind } from '@/lib/finance';

export interface PropertyForm {
  readonly id?: string;
  readonly name: string;
  readonly type: PropertyType;
  readonly country?: string;
  readonly city: string;
  readonly neighborhood: string;
  readonly address: string;
  readonly currency: string;
  readonly purchaseDate?: string;
  readonly purchasePrice?: string;
  readonly purchasePriceKind: PriceKind;
  readonly acquisitionCosts?: string;
  readonly ownershipShare?: string;
  readonly areaSqm?: string;
  readonly rooms?: string;
  readonly buildingYear?: string;
  readonly occupancy: OccupancyStatus;
  readonly monthlyRent?: string;
  readonly monthlyOperatingExpenses?: string;
  readonly rentDueDay?: string;
  readonly hasMortgage: boolean;
  readonly mortgage: {
    readonly lender: string;
    readonly principal?: string;
    readonly rate?: string;
    readonly termYears?: string;
    readonly startDate?: string;
    readonly interestOnlyYears?: string;
    readonly rateType: 'fixed' | 'variable';
  };
  /** Only when creating: saved as the first valuation. */
  readonly currentValue?: string;
  readonly valuationKind: ValuationKind;
  readonly agentContact: string;
  readonly notes: string;
}

export type PropertyFormErrors = Partial<Record<string, string>>;

export function emptyPropertyForm(currency: string): PropertyForm {
  return {
    name: '',
    type: 'apartment',
    city: '',
    neighborhood: '',
    address: '',
    currency,
    purchasePriceKind: 'transaction',
    ownershipShare: '1',
    occupancy: 'let',
    hasMortgage: false,
    mortgage: { lender: '', rateType: 'fixed', termYears: '25' },
    valuationKind: 'owner_estimate',
    agentContact: '',
    notes: '',
  };
}

export function propertyFormFrom(p: Property): PropertyForm {
  const m = p.mortgage;
  return {
    id: p.id,
    name: p.name,
    type: p.type,
    country: p.country || undefined,
    city: p.city ?? '',
    neighborhood: p.neighborhood ?? '',
    address: p.address ?? '',
    currency: p.currency,
    purchaseDate: p.purchaseDate,
    purchasePrice: p.purchasePrice,
    purchasePriceKind: p.purchasePriceKind,
    acquisitionCosts: p.acquisitionCosts,
    ownershipShare: p.ownershipShare,
    areaSqm: p.areaSqm,
    rooms: p.rooms === undefined ? undefined : String(p.rooms),
    buildingYear: p.buildingYear === undefined ? undefined : String(p.buildingYear),
    occupancy: p.occupancy,
    monthlyRent: p.monthlyRent,
    monthlyOperatingExpenses: p.monthlyOperatingExpenses,
    rentDueDay: p.rentDueDay === undefined ? undefined : String(p.rentDueDay),
    hasMortgage: !!m,
    mortgage: {
      lender: m?.lender ?? '',
      principal: m?.originalPrincipal,
      rate: m?.annualRate,
      termYears: m ? String(m.termYears) : '25',
      startDate: m?.startDate,
      interestOnlyYears: m?.interestOnlyYears === undefined ? undefined : String(m.interestOnlyYears),
      rateType: m?.rateType ?? 'fixed',
    },
    valuationKind: 'owner_estimate',
    agentContact: p.agentContact ?? '',
    notes: p.notes ?? '',
  };
}

/** Country change also suggests that country's currency while the price is still empty. */
export function withCountry(f: PropertyForm, country: string): PropertyForm {
  const currency = !f.purchasePrice ? (defaultCurrencyForCountry(country) ?? f.currency) : f.currency;
  return { ...f, country, currency };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const trimmed = (s: string) => (s.trim() === '' ? undefined : s.trim());
const integer = (s: string | undefined) => (s === undefined ? undefined : Number(s));

export type PropertyFormResult =
  | { readonly valid: true; readonly record: NewRecord<Property>; readonly initialValuation?: string }
  | { readonly valid: false; readonly errors: PropertyFormErrors };

export function validatePropertyForm(f: PropertyForm, thisYear: number): PropertyFormResult {
  const errors: PropertyFormErrors = {};
  const nonNegative = (key: string, v: string | undefined) => {
    if (v !== undefined && D(v).isNegative()) errors[key] = 'must_be_non_negative';
  };

  if (!f.name.trim()) errors.name = 'required';
  if (!f.country) errors.country = 'required';
  if (!isCurrencyCode(f.currency)) errors.currency = 'invalid_currency';
  if (f.purchasePrice === undefined) errors.purchasePrice = 'required';
  else if (!D(f.purchasePrice).greaterThan(0)) errors.purchasePrice = 'must_be_positive';
  if (f.purchaseDate !== undefined && !ISO_DATE.test(f.purchaseDate)) errors.purchaseDate = 'invalid_type';
  nonNegative('acquisitionCosts', f.acquisitionCosts);
  nonNegative('monthlyRent', f.monthlyRent);
  nonNegative('monthlyOperatingExpenses', f.monthlyOperatingExpenses);
  nonNegative('currentValue', f.currentValue);
  if (f.ownershipShare === undefined) errors.ownershipShare = 'required';
  else if (!D(f.ownershipShare).greaterThan(0) || D(f.ownershipShare).greaterThan(1)) errors.ownershipShare = 'must_be_between_0_and_1';
  if (f.areaSqm !== undefined && !D(f.areaSqm).greaterThan(0)) errors.areaSqm = 'must_be_positive';
  const rooms = integer(f.rooms);
  if (rooms !== undefined && (rooms < 0 || rooms > 500)) errors.rooms = 'too_big';
  const year = integer(f.buildingYear);
  if (year !== undefined && (year < 1000 || year > thisYear + 10)) errors.buildingYear = 'rate_out_of_range';
  const due = integer(f.rentDueDay);
  if (due !== undefined && (due < 1 || due > 31)) errors.rentDueDay = 'rate_out_of_range';

  let mortgage: Mortgage | undefined;
  if (f.hasMortgage) {
    const m = f.mortgage;
    if (m.principal === undefined) errors['mortgage.principal'] = 'required';
    else if (!D(m.principal).greaterThan(0)) errors['mortgage.principal'] = 'must_be_positive';
    if (m.rate === undefined) errors['mortgage.rate'] = 'required';
    else if (D(m.rate).isNegative() || D(m.rate).greaterThan(1)) errors['mortgage.rate'] = 'rate_out_of_range';
    const term = integer(m.termYears);
    if (term === undefined) errors['mortgage.termYears'] = 'required';
    else if (term < 1 || term > 50) errors['mortgage.termYears'] = 'rate_out_of_range';
    if (m.startDate === undefined) errors['mortgage.startDate'] = 'required';
    else if (!ISO_DATE.test(m.startDate)) errors['mortgage.startDate'] = 'invalid_type';
    const io = integer(m.interestOnlyYears);
    if (io !== undefined && term !== undefined && (io < 0 || io > term)) errors['mortgage.interestOnlyYears'] = 'interest_only_exceeds_term';
    if (Object.keys(errors).every((k) => !k.startsWith('mortgage.'))) {
      mortgage = {
        lender: trimmed(m.lender),
        originalPrincipal: m.principal!,
        annualRate: m.rate!,
        termYears: term!,
        startDate: m.startDate!,
        interestOnlyYears: io,
        rateType: m.rateType,
      };
    }
  }

  if (Object.keys(errors).length > 0) return { valid: false, errors };

  const record: NewRecord<Property> = {
    id: f.id,
    name: f.name.trim(),
    type: f.type,
    country: f.country!,
    city: trimmed(f.city),
    neighborhood: trimmed(f.neighborhood),
    address: trimmed(f.address),
    currency: f.currency,
    purchaseDate: f.purchaseDate,
    purchasePrice: f.purchasePrice!,
    purchasePriceKind: f.purchasePriceKind,
    acquisitionCosts: f.acquisitionCosts,
    ownershipShare: f.ownershipShare!,
    areaSqm: f.areaSqm,
    rooms,
    buildingYear: year,
    occupancy: f.occupancy,
    monthlyRent: f.monthlyRent,
    monthlyOperatingExpenses: f.monthlyOperatingExpenses,
    rentDueDay: due,
    mortgage,
    agentContact: trimmed(f.agentContact),
    notes: trimmed(f.notes),
  };
  const initialValuation = !f.id && f.currentValue !== undefined && D(f.currentValue).greaterThan(0) ? f.currentValue : undefined;
  return { valid: true, record, initialValuation };
}
