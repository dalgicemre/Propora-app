/**
 * Applies search filters to listings. Runs on the device for every source, so
 * a source that ignores a filter can never show a listing that does not match.
 *
 * Rules that protect the user from a wrong match:
 * - Parking "required" keeps only listings that state a garage or parking
 *   space. A listing that does not mention parking is left out.
 * - Parking "preferred" keeps every match and ranks them: confirmed parking
 *   first, then listings that do not say, then listings that say there is none.
 * - "Near the metro" ranks by straight-line distance to the nearest station,
 *   in bands (500 m, 1 km, 2 km), so parking and price still count within a
 *   band. Listings without a stated location come last, never guessed.
 * - With a bedroom filter, a listing that does not state its bedrooms is left out.
 * - Prices in another currency are converted with the user's own exchange
 *   rates. Without a rate the listing is left out and the missing pair is
 *   reported, never compared at a guessed rate.
 * - A listing that states no price is left out of a price range, and counted
 *   (`unpriced`) so the screen can say so. Without a range it is listed, after
 *   the priced ones in any price order; no price is ever estimated for it.
 */
import { D, fxRateBetween, type Decimal, type FxRate } from '@/lib/finance';

import { metroBand, nearestMetro } from './metro/distance';
import { isInPlace } from './places';
import { askingPrice, type BedroomOption, type Listing, type ListingFilters, type ListingSearchResult } from './types';

export function hasConfirmedParking(l: Listing): boolean {
  return l.parking === 'garage' || l.parking === 'parking_space';
}

/** Confirmed, stated as none, or not stated: three different answers, never merged. */
export type ParkingStatus = 'confirmed' | 'none' | 'unknown';

export function parkingStatus(l: Listing): ParkingStatus {
  if (hasConfirmedParking(l)) return 'confirmed';
  return l.parking === 'none' ? 'none' : 'unknown';
}

const PARKING_RANK: Readonly<Record<ParkingStatus, number>> = { confirmed: 0, unknown: 1, none: 2 };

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

/** Asking price per m², or undefined when the price or the area is not stated. */
export function pricePerSqm(l: Listing): Decimal | undefined {
  if (!isPositiveNumber(l.areaSqm) || !isPositiveNumber(l.price)) return undefined;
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
  let unpriced = 0;
  /** `price` in the search's currency; undefined when the listing states none, or has no rate and no range asks for one. */
  const priced: { listing: Listing; price?: Decimal }[] = [];

  for (const l of listings) {
    if (!isInPlace(l, filters.place)) continue;
    if (filters.propertyType && l.propertyType !== filters.propertyType) continue;
    if (filters.parking === 'required' && !hasConfirmedParking(l)) continue;
    if (!matchesBedrooms(l, filters.bedrooms)) continue;

    const asking = askingPrice(l);
    if (!asking) {
      if (min || max) unpriced += 1;
      else priced.push({ listing: l });
      continue;
    }
    const rate = fxRateBetween(asking.currency, filters.currency, rates);
    if (!rate.ok) {
      // Without a price range the listing can still be shown in its own currency.
      if (min || max) {
        missing.add(`${asking.currency}/${filters.currency}`);
        continue;
      }
      priced.push({ listing: l, price: D(asking.amount) });
      continue;
    }
    const price = D(asking.amount).times(rate.value);
    if (min && price.lessThan(min)) continue;
    if (max && price.greaterThan(max)) continue;
    priced.push({ listing: l, price });
  }

  // A listing without a price comes after every priced one, whichever way prices are ordered.
  const unstated = (a: (typeof priced)[number], b: (typeof priced)[number]) => Number(!a.price) - Number(!b.price);
  const byPrice = (a: (typeof priced)[number], b: (typeof priced)[number]) => (a.price && b.price ? a.price.comparedTo(b.price) : unstated(a, b));
  const baseOrder = (a: (typeof priced)[number], b: (typeof priced)[number]): number => {
    switch (filters.sort) {
      case 'price_desc':
        return unstated(a, b) || -byPrice(a, b);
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
  };
  const parkingFirst = filters.parking === 'preferred';
  const byMetro = filters.sort === 'metro_distance';
  const metro = new Map(byMetro ? priced.map((p) => [p.listing.id, nearestMetro(p.listing)] as const) : []);
  const sorted = [...priced].sort((a, b) => {
    if (byMetro) {
      const da = metro.get(a.listing.id);
      const db = metro.get(b.listing.id);
      const band = metroBand(da) - metroBand(db);
      if (band) return band;
      if (parkingFirst) {
        const p = PARKING_RANK[parkingStatus(a.listing)] - PARKING_RANK[parkingStatus(b.listing)];
        if (p) return p;
      }
      if (da && db && da.meters !== db.meters) return da.meters - db.meters;
      return byPrice(a, b);
    }
    if (parkingFirst) {
      const p = PARKING_RANK[parkingStatus(a.listing)] - PARKING_RANK[parkingStatus(b.listing)];
      if (p) return p;
    }
    return baseOrder(a, b);
  });

  return { items: sorted.map((p) => p.listing), missingRates: [...missing].sort(), unpriced };
}
