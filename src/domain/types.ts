/**
 * Domain model shared by the app, the local store and the Supabase schema
 * (supabase/migrations). Monetary values are stored as decimal strings so no
 * precision is lost in JSON or PostgreSQL `numeric` columns.
 */
import type { InvestmentInputs, PriceKind, Provenance, QualityField, ValuationKind } from '@/lib/finance';

export const PROPERTY_TYPES = [
  'apartment',
  'house',
  'villa',
  'commercial',
  'office',
  'retail',
  'land',
  'other',
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** Decimal number serialized as a string, e.g. "250000.00". */
export type DecimalString = string;
/** ISO 8601 calendar date, e.g. "2026-12-04". */
export type IsoDate = string;
/** ISO 8601 timestamp. */
export type IsoDateTime = string;

export interface Mortgage {
  readonly lender?: string;
  readonly originalPrincipal: DecimalString;
  /** Annual rate as a fraction. */
  readonly annualRate: DecimalString;
  readonly termYears: number;
  readonly startDate: IsoDate;
  readonly interestOnlyYears?: number;
  readonly rateType: 'fixed' | 'variable';
}

export type OccupancyStatus = 'let' | 'vacant' | 'owner_occupied' | 'under_renovation';

export interface Property {
  readonly id: string;
  readonly name: string;
  readonly type: PropertyType;
  /** ISO 3166-1 alpha-2 country code. */
  readonly country: string;
  readonly city?: string;
  readonly neighborhood?: string;
  readonly address?: string;
  readonly currency: string;
  readonly purchaseDate?: IsoDate;
  readonly purchasePrice: DecimalString;
  readonly purchasePriceKind: PriceKind;
  /** Transaction taxes, fees and initial renovation paid at purchase. */
  readonly acquisitionCosts?: DecimalString;
  /** Share owned by the user, as a fraction (1 = 100%). */
  readonly ownershipShare: DecimalString;
  readonly areaSqm?: DecimalString;
  readonly rooms?: number;
  readonly buildingYear?: number;
  readonly occupancy: OccupancyStatus;
  readonly monthlyRent?: DecimalString;
  /** Expected monthly operating expenses (service charges, insurance, tax, maintenance). */
  readonly monthlyOperatingExpenses?: DecimalString;
  readonly rentDueDay?: number;
  readonly mortgage?: Mortgage;
  readonly agentContact?: string;
  readonly notes?: string;
  readonly photoUris?: readonly string[];
  readonly isDemo?: boolean;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
}

/** Market value history. Entries are append-only: a new valuation never overwrites an old one. */
export interface Valuation {
  readonly id: string;
  readonly propertyId: string;
  readonly value: DecimalString;
  readonly currency: string;
  readonly kind: ValuationKind;
  readonly valuedOn: IsoDate;
  readonly source?: string;
  readonly note?: string;
  readonly createdAt: IsoDateTime;
}

export const INCOME_CATEGORIES = ['rent', 'deposit', 'other_income'] as const;
export const EXPENSE_CATEGORIES = [
  'maintenance',
  'repairs',
  'insurance',
  'property_tax',
  'service_charge',
  'management',
  'utilities',
  'mortgage_payment',
  'renovation',
  'legal',
  'other_expense',
] as const;
export type TransactionCategory = (typeof INCOME_CATEGORIES)[number] | (typeof EXPENSE_CATEGORIES)[number];

export interface Transaction {
  readonly id: string;
  readonly propertyId: string;
  readonly direction: 'income' | 'expense';
  readonly category: TransactionCategory;
  readonly amount: DecimalString;
  readonly currency: string;
  readonly occurredOn: IsoDate;
  readonly note?: string;
  readonly createdAt: IsoDateTime;
}

export type DocumentKind = 'title_deed' | 'contract' | 'lease' | 'insurance' | 'tax' | 'invoice' | 'photo' | 'other';

export interface PropertyDocument {
  readonly id: string;
  readonly propertyId: string;
  readonly name: string;
  readonly kind: DocumentKind;
  /** Path in the private Supabase Storage bucket, or a local file URI in guest mode. */
  readonly storagePath: string;
  readonly mimeType?: string;
  readonly sizeBytes?: number;
  readonly expiresOn?: IsoDate;
  readonly createdAt: IsoDateTime;
}

/** Investment pipeline stages, in order (product requirements §16). */
export const OPPORTUNITY_STATUSES = [
  'discovered',
  'under_review',
  'contacted_agent',
  'viewing_scheduled',
  'negotiating',
  'offer_submitted',
  'due_diligence',
  'purchased',
  'rejected',
] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

/** Stages used before the nine-stage pipeline, mapped for data saved on a device by an earlier build. */
const LEGACY_STATUSES: Readonly<Record<string, OpportunityStatus>> = {
  researching: 'discovered',
  shortlisted: 'under_review',
  offer_made: 'offer_submitted',
};

export function normalizeOpportunityStatus(status: string): OpportunityStatus {
  if ((OPPORTUNITY_STATUSES as readonly string[]).includes(status)) return status as OpportunityStatus;
  return LEGACY_STATUSES[status] ?? 'discovered';
}

/** A saved property investment analysis (an "opportunity" before purchase). */
export interface SavedAnalysis {
  readonly id: string;
  readonly name: string;
  readonly propertyType: PropertyType;
  readonly country?: string;
  readonly city?: string;
  readonly neighborhood?: string;
  readonly address?: string;
  readonly listingUrl?: string;
  readonly rooms?: number;
  readonly buildingYear?: number;
  readonly priceKind: PriceKind;
  readonly inputs: InvestmentInputs;
  readonly provenance: Partial<Record<QualityField, Provenance>>;
  readonly status: OpportunityStatus;
  readonly notes?: string;
  /** Set when the analysis was started from a listing found in the app. */
  readonly listingOrigin?: ListingOrigin;
  readonly isDemo?: boolean;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
}

/**
 * The listing an analysis was started from. Kept with the analysis so the app
 * can always say where its source data came from, and whether that source was
 * a demo listing rather than a real property for sale.
 */
export interface ListingOrigin {
  readonly kind: 'demo' | 'live';
  readonly sourceId: string;
  readonly sourceName: string;
  readonly listingId: string;
  /** Link to the original listing; demo listings have none. */
  readonly url?: string;
  readonly retrievedAt: IsoDateTime;
}

/** Reusable set of cost assumptions, created by the user. */
export interface CostTemplate {
  readonly id: string;
  readonly name: string;
  readonly country?: string;
  readonly acquisition: NonNullable<InvestmentInputs['acquisition']>;
  readonly operatingExpenses: NonNullable<InvestmentInputs['operatingExpenses']>;
  readonly vacancyRate?: string;
  readonly createdAt: IsoDateTime;
}
