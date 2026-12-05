/**
 * Applies search filters to listings. Runs on the device for every source, so
 * a source that ignores a filter can never show a listing that does not match.
 *
 * Rules that protect the user from a wrong match:
 * - Parking "required" keeps only listings that state a garage or parking
 *   space. A listing that does not mention parking is left out.
 * - With a bedroom filter, a listing that does not state its bedrooms is left out.
 * - Prices in another currency are converted with the user's own exchange
 *   rates. Without a rate the listing is left out and the missing pair is
 *   reported, never compared at a guessed rate.
 */
import { D, fxRateBetween, type Decimal, type FxRate } from '@/lib/finance';

import type { BedroomOption, Listing, ListingFilters, ListingSearchResult } from './types';

export function hasConfirmedParking(l: Listing): boolean {
  return l.parking === 'garage' || l.parking === 'parking_space';
}

function matchesBedrooms(l: Listing, options: readonly BedroomOption[]): boolean {
  if (options.length === 0) return true;
  if (l.bedrooms === undefined) return false;
  const n = l.bedrooms;
  return options.some((o) => (o === '4+' ? n >= 4 : n === Number(o)));
}

function isPositiveNumber(v: string | undefined): v is string {
  if (v === undefined || v.trim() === '') return false;
  try {
    return D(v).greaterThan(0);
  } catch {
    return false;
  }
}

/** Asking price per m², or undefined when the area is not stated. */
export function pricePerSqm(l: Listing): Decimal | undefined {
  if (!isPositiveNumber(l.areaSqm)) return undefined;
  return D(l.price).dividedBy(l.areaSqm);
}

export function filterListings(
  listings: readonly Listing[],
  filters: ListingFilters,
  rates: readonly FxRate[],
): ListingSearchResult {
  const min = isPositiveNumber(filters.minPrice) ? D(filters.minPrice) : undefined;
  const max = isPositiveNumber(filters.maxPrice) ? D(filters.maxPrice) : undefined;
  const missing = new Set<string>();
  const priced: { listing: Listing; price: Decimal }[] = [];

  for (const l of listings) {
    if (l.market !== filters.market) continue;
    if (filters.propertyType && l.propertyType !== filters.propertyType) continue;
    if (filters.parking === 'required' && !hasConfirmedParking(l)) continue;
    if (!matchesBedrooms(l, filters.bedrooms)) continue;

    const rate = fxRateBetween(l.currency, filters.currency, rates);
    if (!rate.ok) {
      // Without a price range the listing can still be shown in its own currency.
      if (min || max) {
        missing.add(`${l.currency}/${filters.currency}`);
        continue;
      }
      priced.push({ listing: l, price: D(l.price) });
      continue;
    }
    const price = D(l.price).times(rate.value);
    if (min && price.lessThan(min)) continue;
    if (max && price.greaterThan(max)) continue;
    priced.push({ listing: l, price });
  }

  const byPrice = (a: (typeof priced)[number], b: (typeof priced)[number]) => a.price.comparedTo(b.price);
  const sorted = [...priced].sort((a, b) => {
    switch (filters.sort) {
      case 'price_desc':
        return -byPrice(a, b);
      case 'price_per_sqm': {
        const pa = pricePerSqm(a.listing);
        const pb = pricePerSqm(b.listing);
        if (!pa || !pb) return pa ? -1 : pb ? 1 : byPrice(a, b);
        return pa.comparedTo(pb);
      }
      case 'newest':
        return (b.listing.listedOn ?? '').localeCompare(a.listing.listedOn ?? '') || byPrice(a, b);
      default:
        return byPrice(a, b);
    }
  });

  return { items: sorted.map((p) => p.listing), missingRates: [...missing].sort() };
}
