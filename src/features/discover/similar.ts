/**
 * "Benzerlerini bul": other homes like one listing, within the current search.
 *
 * Candidates are the search's own matches, so the user's criteria still hold
 * (a €150,000 ceiling stays a ceiling). They are ranked by how close they are
 * to the reference home, in this order of weight: neighbourhood, price, floor
 * area and bedrooms. Each comes with one short line that names where it is
 * relative to the reference and its most useful difference, from the two
 * listings' own data: "Aynı mahallede, 8.000 € daha uygun."
 */
import { hasConfirmedParking } from '@/features/listings/filter';
import { distanceMeters } from '@/features/listings/metro/distance';
import type { Listing } from '@/features/listings/types';
import { D } from '@/lib/finance';

/** Where a similar home is, relative to the reference. */
export type SimilarPlace =
  | { readonly kind: 'same_neighborhood' }
  /** Straight-line distance between the two stated points, rounded to 100 m. */
  | { readonly kind: 'distance'; readonly meters: number }
  | { readonly kind: 'other_neighborhood' };

/** The one difference worth saying, with what it costs when there is a trade-off. */
export type SimilarDifference =
  | { readonly kind: 'cheaper'; readonly amount: string; readonly currency: string; readonly smallerSqm?: number }
  | { readonly kind: 'larger'; readonly sqm: number; readonly pricier?: string; readonly currency: string }
  | { readonly kind: 'parking' }
  | { readonly kind: 'bedrooms'; readonly delta: number }
  | { readonly kind: 'pricier'; readonly amount: string; readonly currency: string }
  | { readonly kind: 'smaller'; readonly sqm: number }
  | { readonly kind: 'alike' };

export interface SimilarHome {
  readonly listing: Listing;
  readonly place: SimilarPlace;
  readonly difference: SimilarDifference;
  /** 0 is identical; lower is closer. */
  readonly score: number;
}

/** The closest few, so the list stays about one home and leaves the rest of the search for "Başka evler göster". */
export const SIMILAR_LIMIT = 6;
const WEIGHTS = { place: 0.35, price: 0.3, size: 0.2, rooms: 0.15 } as const;
/** A difference of this share of the reference counts as fully different. */
const FULL_GAP = 0.25;
/** Points further apart than this count as fully different places. */
const FAR_METERS = 3000;
/** Smallest price gap worth naming: €1,000, and at least 1% of the price. */
const MIN_PRICE_GAP = 1000;
const MIN_AREA_GAP = 3;
/** A smaller area is named beside a lower price from this many m². */
const TRADE_OFF_AREA = 5;

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

function placeOf(ref: Listing, l: Listing): { place: SimilarPlace; gap: number } {
  if (same(ref.neighborhood, l.neighborhood)) return { place: { kind: 'same_neighborhood' }, gap: 0 };
  if (ref.location && l.location) {
    const meters = distanceMeters(ref.location, l.location);
    return { place: { kind: 'distance', meters: Math.max(100, Math.round(meters / 100) * 100) }, gap: Math.min(1, meters / FAR_METERS) };
  }
  return { place: { kind: 'other_neighborhood' }, gap: 1 };
}

function relativeGap(a: number | undefined, b: number | undefined): number {
  if (a === undefined || b === undefined || !(a > 0)) return 0.5;
  return Math.min(1, Math.abs(b - a) / a / FULL_GAP);
}

const area = (l: Listing) => (l.areaSqm ? Number(l.areaSqm) : undefined);

function differenceOf(ref: Listing, l: Listing): SimilarDifference {
  const comparablePrice = ref.currency === l.currency;
  const priceGap = comparablePrice ? D(ref.price).minus(l.price) : D(0);
  const minGap = Math.max(MIN_PRICE_GAP, Number(ref.price) * 0.01);
  const refArea = area(ref);
  const lArea = area(l);
  const areaGap = refArea !== undefined && lArea !== undefined ? Math.round(lArea - refArea) : 0;

  if (priceGap.greaterThanOrEqualTo(minGap)) {
    return {
      kind: 'cheaper',
      amount: priceGap.toFixed(0),
      currency: ref.currency,
      ...(areaGap <= -TRADE_OFF_AREA ? { smallerSqm: -areaGap } : {}),
    };
  }
  if (areaGap >= MIN_AREA_GAP) {
    const pricier = priceGap.negated();
    return { kind: 'larger', sqm: areaGap, currency: ref.currency, ...(pricier.greaterThanOrEqualTo(minGap) ? { pricier: pricier.toFixed(0) } : {}) };
  }
  if (hasConfirmedParking(l) && !hasConfirmedParking(ref)) return { kind: 'parking' };
  if (ref.bedrooms !== undefined && l.bedrooms !== undefined && ref.bedrooms !== l.bedrooms) return { kind: 'bedrooms', delta: l.bedrooms - ref.bedrooms };
  if (priceGap.negated().greaterThanOrEqualTo(minGap)) return { kind: 'pricier', amount: priceGap.negated().toFixed(0), currency: ref.currency };
  if (areaGap <= -MIN_AREA_GAP) return { kind: 'smaller', sqm: -areaGap };
  return { kind: 'alike' };
}

/**
 * Homes like `ref` among `matches` (the current search's results), closest
 * first. The reference itself, and other agencies' copies of it, are left out.
 */
export function similarHomes(ref: Listing, matches: readonly Listing[], limit = SIMILAR_LIMIT): SimilarHome[] {
  const itself = new Set([ref.id, ...(ref.alsoListedAt ?? []).map((c) => c.id)]);
  const refPrice = Number(ref.price);
  return matches
    .filter((l) => !itself.has(l.id))
    .map((l) => {
      const { place, gap } = placeOf(ref, l);
      const price = ref.currency === l.currency ? relativeGap(refPrice, Number(l.price)) : 0.5;
      const size = relativeGap(area(ref), area(l));
      const rooms = ref.bedrooms !== undefined && l.bedrooms !== undefined ? Math.min(1, Math.abs(l.bedrooms - ref.bedrooms) / 2) : 0.5;
      const score = WEIGHTS.place * gap + WEIGHTS.price * price + WEIGHTS.size * size + WEIGHTS.rooms * rooms;
      return { listing: l, place, difference: differenceOf(ref, l), score };
    })
    .sort((a, b) => a.score - b.score || D(a.listing.price).comparedTo(D(b.listing.price)) || a.listing.id.localeCompare(b.listing.id))
    .slice(0, limit);
}
