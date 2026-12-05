/**
 * When a search finds nothing (or nothing the user has not seen), one
 * specific way to widen it, with how many homes it would add. It is only
 * offered: the search changes when the user taps it, never before.
 *
 * The smallest change that finds something is offered first: parking from
 * required to preferred, the price ceiling up by 10%, the next room layout,
 * no price floor, any property type, then the ceiling up by 25%. There is no
 * neighbourhood filter yet, so "search the neighbouring districts" is not
 * one of them.
 */
import { filterListings } from '@/features/listings/filter';
import type { BedroomOption, Listing, ListingFilters } from '@/features/listings/types';
import type { FxRate } from '@/lib/finance';

export type Expansion =
  | { readonly kind: 'parking_preferred' }
  | { readonly kind: 'raise_max'; readonly maxPrice: string; readonly currency: string }
  | { readonly kind: 'add_layout'; readonly bedrooms: BedroomOption }
  | { readonly kind: 'drop_min' }
  | { readonly kind: 'any_type' };

export interface ExpansionOffer {
  readonly expansion: Expansion;
  /** The search with the change applied. */
  readonly filters: ListingFilters;
  /** Homes the changed search finds that the current one does not (and that are not excluded). */
  readonly count: number;
}

const ORDER: readonly BedroomOption[] = ['0', '1', '2', '3', '4+'];

/** A higher price ceiling: up by `share`, rounded up to a round 5,000. */
function raisedMax(max: string, share: number): string {
  return String(Math.ceil((Number(max) * (1 + share)) / 5000) * 5000);
}

function candidates(f: ListingFilters): { expansion: Expansion; filters: ListingFilters }[] {
  const out: { expansion: Expansion; filters: ListingFilters }[] = [];
  if (f.parking === 'required') out.push({ expansion: { kind: 'parking_preferred' }, filters: { ...f, parking: 'preferred' } });
  const raise = (share: number) => {
    if (!f.maxPrice || !(Number(f.maxPrice) > 0)) return;
    const maxPrice = raisedMax(f.maxPrice, share);
    out.push({ expansion: { kind: 'raise_max', maxPrice, currency: f.currency }, filters: { ...f, maxPrice } });
  };
  raise(0.1);
  if (f.bedrooms.length) {
    const at = f.bedrooms.map((b) => ORDER.indexOf(b)).filter((i) => i >= 0);
    // One layout more: the next larger first (more room for the money is the usual ask), then the next smaller.
    for (const i of [Math.max(...at) + 1, Math.min(...at) - 1]) {
      const b = ORDER[i];
      if (b && !f.bedrooms.includes(b)) {
        out.push({ expansion: { kind: 'add_layout', bedrooms: b }, filters: { ...f, bedrooms: [...f.bedrooms, b], roomRequest: undefined } });
      }
    }
  }
  if (f.minPrice) out.push({ expansion: { kind: 'drop_min' }, filters: { ...f, minPrice: undefined } });
  if (f.propertyType) out.push({ expansion: { kind: 'any_type' }, filters: { ...f, propertyType: undefined } });
  // Last: a bigger step on the ceiling, still a ceiling.
  raise(0.25);
  return out;
}

/**
 * The first widening that finds at least one home the current search does not
 * show and `exclude` does not hold, or none.
 */
export function suggestExpansion(
  all: readonly Listing[],
  criteria: ListingFilters,
  rates: readonly FxRate[],
  exclude: ReadonlySet<string> = new Set(),
): ExpansionOffer | undefined {
  const current = new Set(filterListings(all, criteria, rates).items.map((l) => l.id));
  for (const c of candidates(criteria)) {
    const count = filterListings(all, c.filters, rates).items.filter((l) => !current.has(l.id) && !exclude.has(l.id)).length;
    if (count > 0) return { ...c, count };
  }
  return undefined;
}
