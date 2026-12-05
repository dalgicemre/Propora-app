/**
 * The current property search: mode (demo or live), filters and the
 * plain-language query. Kept in memory only, so each app start begins with a
 * clean search.
 */
import { create } from 'zustand';

import { marketById, PILOT_MARKET } from './markets';
import { hasLiveSource } from './providers';
import type { InferredFilters } from './query';
import type { ListingFilters, ListingSourceKind } from './types';

export function defaultFilters(marketId: string): ListingFilters {
  const market = marketById(marketId) ?? PILOT_MARKET;
  return { market: market.id, currency: market.currency, bedrooms: [], parking: 'any', sort: 'price_asc' };
}

/** Live listings when the market has a live source; otherwise the labelled demo listings. */
export function defaultMode(marketId: string): ListingSourceKind {
  return hasLiveSource(marketId) ? 'live' : 'demo';
}

interface ListingSearchState {
  readonly mode: ListingSourceKind;
  readonly filters: ListingFilters;
  readonly query: string;
  setMode(mode: ListingSourceKind): void;
  setFilters(patch: Partial<ListingFilters>): void;
  /**
   * Replaces the filters with those read from a plain-language query. Filters
   * the query does not mention go back to their defaults, so an old price
   * range never lingers under a new search. The sort order is kept.
   */
  applyInferred(inferred: InferredFilters): void;
  setQuery(query: string): void;
  openMarket(marketId: string): void;
  reset(): void;
}

export const useListingSearchStore = create<ListingSearchState>()((set, get) => ({
  mode: defaultMode(PILOT_MARKET.id),
  filters: defaultFilters(PILOT_MARKET.id),
  query: '',
  setMode: (mode) => set({ mode }),
  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  applyInferred: (inferred) =>
    set((s) => ({ filters: { ...defaultFilters(inferred.market ?? s.filters.market), sort: s.filters.sort, ...inferred } })),
  setQuery: (query) => set({ query }),
  openMarket: (marketId) => {
    if (get().filters.market === marketId) return;
    set({ filters: defaultFilters(marketId), mode: defaultMode(marketId), query: '' });
  },
  reset: () => set((s) => ({ filters: defaultFilters(s.filters.market), query: '' })),
}));
