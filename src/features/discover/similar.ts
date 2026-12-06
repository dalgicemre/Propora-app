/**
 * "Benzerlerini bul": other homes like one listing, within the current search.
 *
 * Candidates are the search's own matches, so the user's criteria still hold
 * (a €150,000 ceiling stays a ceiling, the city stays the city). The home
 * itself and other agencies' copies of it are left out; a different flat in
 * the same building stays in. They are ranked by how close they are to the
 * reference home: place, then rooms, budget and floor area. Each comes with
 * one short line from the two listings' own data, naming where it is and
 * what differs: "Aynı bina · bir kat aşağıda", "8 m² daha geniş · 6.000 €
 * daha uygun". Nothing is compared that either listing does not state.
 */
import { hasConfirmedParking } from '@/features/listings/filter';
import { distanceMeters } from '@/features/listings/metro/distance';
import { askingPrice, type BuyerCommission, type Listing } from '@/features/listings/types';
import { D } from '@/lib/finance';

/** Where a similar home is, relative to the reference. */
export type SimilarPlace =
  /** Both listings name the same building; `floorDelta` is this floor minus the reference's, when both state one. */
  | { readonly kind: 'same_building'; readonly floorDelta?: number }
  | { readonly kind: 'same_neighborhood' }
  /** Straight-line distance between the two stated points, rounded to 100 m. */
  | { readonly kind: 'distance'; readonly meters: number }
  | { readonly kind: 'other_neighborhood' };

/** One stated difference from the reference home. */
export type SimilarFact =
  | { readonly kind: 'larger'; readonly sqm: number }
  | { readonly kind: 'smaller'; readonly sqm: number }
  | { readonly kind: 'cheaper'; readonly amount: string; readonly currency: string }
  | { readonly kind: 'pricier'; readonly amount: string; readonly currency: string }
  | { readonly kind: 'bedrooms'; readonly delta: number }
  /** This home states parking and the reference does not. */
  | { readonly kind: 'parking' }
  /** Both state who pays the buyer's commission, and they differ: this home's terms. */
  | { readonly kind: 'commission'; readonly commission: BuyerCommission }
  /** Nothing above differs: `same` when price and area are exactly equal. */
  | { readonly kind: 'alike'; readonly same: boolean };

export interface SimilarHome {
  readonly listing: Listing;
  readonly place: SimilarPlace;
  /** Up to three differences, size and price first. */
  readonly facts: readonly SimilarFact[];
  /** 0 is identical; lower is closer. */
  readonly score: number;
}

/** The closest few, so the list stays about one home and leaves the rest of the search for "Başka evler göster". */
export const SIMILAR_LIMIT = 6;
/** Location first, then rooms, budget and area. */
const WEIGHTS = { place: 0.35, rooms: 0.25, price: 0.25, size: 0.15 } as const;
/** A difference of this share of the reference counts as fully different. */
const FULL_GAP = 0.25;
/** Points further apart than this count as fully different places. */
const FAR_METERS = 3000;
/** Smallest price gap worth naming: €1,000, and at least 1% of the price. */
const MIN_PRICE_GAP = 1000;
const MIN_AREA_GAP = 3;
const MAX_FACTS = 3;

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

function placeOf(ref: Listing, l: Listing): { place: SimilarPlace; gap: number } {
  if (same(ref.building, l.building) && (!ref.neighborhood || !l.neighborhood || same(ref.neighborhood, l.neighborhood))) {
    const floorDelta = ref.floor !== undefined && l.floor !== undefined ? l.floor - ref.floor : undefined;
    return { place: { kind: 'same_building', ...(floorDelta !== undefined ? { floorDelta } : {}) }, gap: 0 };
  }
  if (same(ref.neighborhood, l.neighborhood)) return { place: { kind: 'same_neighborhood' }, gap: 0.05 };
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
/** Both prices, when both homes state one in the same currency; a price that is not stated is never compared. */
function prices(ref: Listing, l: Listing): { readonly ref: string; readonly other: string; readonly currency: string } | undefined {
  const a = askingPrice(ref);
  const b = askingPrice(l);
  return a && b && a.currency === b.currency ? { ref: a.amount, other: b.amount, currency: a.currency } : undefined;
}

function factsOf(ref: Listing, l: Listing): SimilarFact[] {
  const facts: SimilarFact[] = [];
  const refArea = area(ref);
  const lArea = area(l);
  const areaGap = refArea !== undefined && lArea !== undefined ? Math.round(lArea - refArea) : 0;
  if (areaGap >= MIN_AREA_GAP) facts.push({ kind: 'larger', sqm: areaGap });
  else if (areaGap <= -MIN_AREA_GAP) facts.push({ kind: 'smaller', sqm: -areaGap });

  const p = prices(ref, l);
  if (p) {
    const priceGap = D(p.ref).minus(p.other);
    const minGap = Math.max(MIN_PRICE_GAP, Number(p.ref) * 0.01);
    if (priceGap.greaterThanOrEqualTo(minGap)) facts.push({ kind: 'cheaper', amount: priceGap.toFixed(0), currency: p.currency });
    else if (priceGap.negated().greaterThanOrEqualTo(minGap)) facts.push({ kind: 'pricier', amount: priceGap.negated().toFixed(0), currency: p.currency });
  }
  if (ref.bedrooms !== undefined && l.bedrooms !== undefined && ref.bedrooms !== l.bedrooms) facts.push({ kind: 'bedrooms', delta: l.bedrooms - ref.bedrooms });
  if (hasConfirmedParking(l) && !hasConfirmedParking(ref)) facts.push({ kind: 'parking' });
  if (ref.buyerCommission && l.buyerCommission && ref.buyerCommission !== l.buyerCommission) facts.push({ kind: 'commission', commission: l.buyerCommission });

  if (facts.length) return facts.slice(0, MAX_FACTS);
  const exact = !!p && D(p.ref).equals(p.other) && refArea !== undefined && refArea === lArea;
  return [{ kind: 'alike', same: exact }];
}

/**
 * Homes like `ref` among `matches` (the current search's results), closest
 * first. The reference itself, and other agencies' copies of it, are left out.
 */
export function similarHomes(ref: Listing, matches: readonly Listing[], limit = SIMILAR_LIMIT): SimilarHome[] {
  const itself = new Set([ref.id, ...(ref.alsoListedAt ?? []).map((c) => c.id)]);
  return matches
    .filter((l) => !itself.has(l.id))
    .map((l) => {
      const { place, gap } = placeOf(ref, l);
      const p = prices(ref, l);
      const price = p ? relativeGap(Number(p.ref), Number(p.other)) : 0.5;
      const size = relativeGap(area(ref), area(l));
      const rooms = ref.bedrooms !== undefined && l.bedrooms !== undefined ? Math.min(1, Math.abs(l.bedrooms - ref.bedrooms) / 2) : 0.5;
      const score = WEIGHTS.place * gap + WEIGHTS.price * price + WEIGHTS.size * size + WEIGHTS.rooms * rooms;
      return { listing: l, place, facts: factsOf(ref, l), score };
    })
    .sort((a, b) => a.score - b.score || D(a.listing.price ?? 0).comparedTo(D(b.listing.price ?? 0)) || a.listing.id.localeCompare(b.listing.id))
    .slice(0, limit);
}
