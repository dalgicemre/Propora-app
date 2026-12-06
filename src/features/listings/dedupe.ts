/**
 * The same home listed by more than one agency is shown once.
 *
 * Two listings are taken to be the same home only when the evidence agrees
 * on every point both of them state, and they state enough to tell:
 *
 * - they come from different sources (one agency does not list a home twice
 *   under two ids; if it did, that is its own record to fix);
 * - same market, property type and bedrooms;
 * - floor area within 2% (at least 1 m²), so rounding differs but a
 *   different flat in the same block does not match;
 * - asking price within 5%, since agencies often differ a little;
 * - the same neighbourhood, or stated points within 150 m of each other;
 * - the same floor and building year where both state them.
 *
 * A listing without a floor area, bedrooms or a stated price never
 * matches: too little to go on. The cheapest copy is shown, with the others named on it, so the
 * user sees the lowest asking price and every source that lists the home.
 */
import { D } from '@/lib/finance';

import { distanceMeters } from './metro/distance';
import { askingPrice, type Listing, type ListingCopy } from './types';

const AREA_TOLERANCE = 0.02;
const PRICE_TOLERANCE = 0.05;
const NEAR_METERS = 150;

const sameText = (a: string, b: string) => a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

/** Whether two listings are the same home, on the evidence they state. */
export function isSameHome(a: Listing, b: Listing): boolean {
  if (a.source.id === b.source.id || a.source.kind !== b.source.kind) return false;
  if (a.market !== b.market || !a.propertyType || a.propertyType !== b.propertyType) return false;
  const pa = askingPrice(a);
  const pb = askingPrice(b);
  if (!pa || !pb || pa.currency !== pb.currency) return false;
  if (a.bedrooms === undefined || b.bedrooms === undefined || a.bedrooms !== b.bedrooms) return false;
  if (!a.areaSqm || !b.areaSqm) return false;

  const areaA = D(a.areaSqm);
  const areaB = D(b.areaSqm);
  if (areaA.lessThanOrEqualTo(0) || areaB.lessThanOrEqualTo(0)) return false;
  const areaGap = areaA.minus(areaB).abs();
  if (areaGap.greaterThan(Math.max(1, areaA.times(AREA_TOLERANCE).toNumber()))) return false;

  const priceA = D(pa.amount);
  const priceB = D(pb.amount);
  if (priceA.lessThanOrEqualTo(0) || priceB.lessThanOrEqualTo(0)) return false;
  if (priceA.minus(priceB).abs().dividedBy(priceA).greaterThan(PRICE_TOLERANCE)) return false;

  const samePlace =
    (a.location && b.location && distanceMeters(a.location, b.location) <= NEAR_METERS) ||
    (!!a.neighborhood && !!b.neighborhood && sameText(a.neighborhood, b.neighborhood));
  if (!samePlace) return false;

  if (a.floor !== undefined && b.floor !== undefined && a.floor !== b.floor) return false;
  if (a.totalFloors !== undefined && b.totalFloors !== undefined && a.totalFloors !== b.totalFloors) return false;
  if (a.buildingYear !== undefined && b.buildingYear !== undefined && a.buildingYear !== b.buildingYear) return false;
  return true;
}

function copyOf(l: Listing): ListingCopy {
  return { id: l.id, source: l.source, url: l.url, price: l.price, currency: l.currency };
}

/** Cheapest first; then the one with photos; then the id, so the choice never changes between runs. */
function preferred(a: Listing, b: Listing): number {
  // Only listings that state a price are ever grouped (isSameHome).
  const byPrice = D(a.price ?? 0).comparedTo(D(b.price ?? 0));
  if (byPrice) return byPrice;
  const byPhotos = Number(b.photos.length > 0) - Number(a.photos.length > 0);
  return byPhotos || a.id.localeCompare(b.id);
}

/**
 * Groups listings of the same home and keeps one per home, in the order the
 * first copy of each appeared. The kept listing lists the others in
 * `alsoListedAt`.
 */
export function dedupeListings(listings: readonly Listing[]): readonly Listing[] {
  const groups: Listing[][] = [];
  for (const l of listings) {
    // A home joins a group only if it matches every listing already in it.
    const group = groups.find((g) => g.every((m) => isSameHome(m, l)));
    if (group) group.push(l);
    else groups.push([l]);
  }
  return groups.map((g) => {
    if (g.length === 1) return g[0] as Listing;
    const [kept, ...others] = [...g].sort(preferred) as [Listing, ...Listing[]];
    return { ...kept, alsoListedAt: others.map(copyOf) };
  });
}
