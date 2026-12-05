/**
 * The current property search: mode (demo or live), filters and the
 * plain-language query.
 *
 * The filters are the user's last search: they are kept on the device, so a
 * returning user opens Keşfet on listings that fit it. A first-time user has
 * none (`seeded` is false) and starts by saying what they want; nothing is
 * filled in for them, from a questionnaire or a sample.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { persistStorage } from '@/lib/storage';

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

/**
 * The sample search an earlier preview build saved on first start. A device
 * that still holds it, untouched, starts again as a first-time user.
 */
const OLD_SAMPLE_SEARCH = JSON.stringify({
  ...defaultFilters(PILOT_MARKET.id),
  propertyType: 'apartment',
  minPrice: '100000',
  maxPrice: '150000',
  bedrooms: ['1', '2'],
  roomRequest: { text: '1+1 / 2+1', convention: 'tr_plus' },
  purpose: 'rental',
});

interface ListingSearchState {
  readonly mode: ListingSourceKind;
  readonly filters: ListingFilters;
  readonly query: string;
  /** The user has searched on this device: Keşfet opens on that search. */
  readonly seeded: boolean;
  setMode(mode: ListingSourceKind): void;
  setFilters(patch: Partial<ListingFilters>): void;
  /** Replaces every preference (the search assistant and the preference editor). */
  replaceFilters(filters: ListingFilters): void;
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

export const useListingSearchStore = create<ListingSearchState>()(
  persist(
    (set, get) => ({
      mode: defaultMode(PILOT_MARKET.id),
      filters: defaultFilters(PILOT_MARKET.id),
      query: '',
      seeded: false,
      setMode: (mode) => set({ mode }),
      setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch }, seeded: true })),
      replaceFilters: (filters) => set({ filters, seeded: true }),
      applyInferred: (inferred) =>
        set((s) => ({
          filters: { ...defaultFilters(inferred.market ?? s.filters.market), sort: s.filters.sort, ...inferred },
          seeded: true,
        })),
      setQuery: (query) => set({ query }),
      openMarket: (marketId) => {
        if (get().filters.market === marketId) return;
        set({ filters: defaultFilters(marketId), mode: defaultMode(marketId), query: '', seeded: true });
      },
      reset: () => set((s) => ({ filters: defaultFilters(s.filters.market), query: '', seeded: true })),
    }),
    {
      name: 'propora.search',
      storage: persistStorage,
      version: 2,
      // Only the preferences are saved; the mode follows the sources available at start.
      partialize: (s) => ({ filters: s.filters, seeded: s.seeded }),
      migrate: (persisted, version) => {
        const saved = persisted as { filters?: ListingFilters; seeded?: boolean } | undefined;
        if (version < 2 && saved?.filters && JSON.stringify(saved.filters) === OLD_SAMPLE_SEARCH) {
          return { filters: defaultFilters(PILOT_MARKET.id), seeded: false };
        }
        return saved as { filters: ListingFilters; seeded: boolean };
      },
    },
  ),
);
