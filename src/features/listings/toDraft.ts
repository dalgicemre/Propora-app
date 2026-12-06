/**
 * Starts an investment analysis from a listing. Price, currency, location,
 * size and rooms come from the listing and are tagged "from listing", so the
 * analysis always shows which numbers the seller stated and which the user
 * estimated. Nothing the listing does not state is filled in: a listing
 * without a price leaves the price for the user to enter, and one without a
 * type starts as "other" for the user to set.
 */
import type { ListingOrigin } from '@/domain/types';
import { defaultCurrencyForCountry } from '@/domain/reference';
import { newDraft, type AnalysisDraft } from '@/features/analysis/draft';

import type { Listing } from './types';

export function listingOrigin(l: Listing): ListingOrigin {
  return {
    kind: l.source.kind,
    sourceId: l.source.id,
    sourceName: l.source.name,
    listingId: l.id,
    url: l.url,
    retrievedAt: l.retrievedAt,
  };
}

export function draftFromListing(l: Listing, reportingCurrency: string): AnalysisDraft {
  // The analysis needs a currency; without a stated price, the country's usual one, which the user can change.
  const base = newDraft({ currency: l.currency ?? defaultCurrencyForCountry(l.country) ?? reportingCurrency, reportingCurrency, country: l.country });
  return {
    ...base,
    name: l.title.slice(0, 120),
    propertyType: l.propertyType ?? 'other',
    city: l.city,
    neighborhood: l.neighborhood,
    listingUrl: l.url,
    rooms: l.rooms === undefined ? undefined : String(l.rooms),
    buildingYear: l.buildingYear === undefined ? undefined : String(l.buildingYear),
    priceKind: 'asking',
    purchasePrice: l.price,
    areaSqm: l.areaSqm,
    provenance: {
      ...base.provenance,
      ...(l.price ? { purchasePrice: 'listing' as const } : {}),
      ...(l.areaSqm ? { areaSqm: 'listing' as const } : {}),
    },
    // Not `isDemo`: that marks the built-in sample portfolio. An analysis of a
    // demo listing is the user's own work; listingOrigin.kind says the listing was a demo.
    listingOrigin: listingOrigin(l),
  };
}

/**
 * Adds the user's estimates to a draft started from a listing: monthly rent,
 * annual running costs (one fixed yearly amount) and purchase taxes and fees
 * (a share of the price). Each is tagged as an estimate; empty ones add nothing.
 */
export function withEstimates(
  base: AnalysisDraft,
  e: { readonly monthlyRent?: string; readonly annualExpenses?: string; readonly purchaseCostRate?: string },
): AnalysisDraft {
  return {
    ...base,
    monthlyRent: e.monthlyRent,
    provenance: {
      ...base.provenance,
      ...(e.monthlyRent ? { monthlyRent: 'estimate' as const } : {}),
      ...(e.annualExpenses ? { operatingExpenses: 'estimate' as const } : {}),
      ...(e.purchaseCostRate ? { acquisitionCosts: 'estimate' as const } : {}),
    },
    operating: {
      ...base.operating,
      otherOperatingExpenses: { ...base.operating.otherOperatingExpenses, mode: 'fixed', value: e.annualExpenses },
    },
    acquisition: {
      ...base.acquisition,
      otherAcquisitionCosts: { mode: 'percent', value: e.purchaseCostRate, base: 'purchase_price' },
    },
  };
}
