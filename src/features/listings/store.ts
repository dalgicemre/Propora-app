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

import { currencyForPlace, normalizePlace, samePlace, TEST_PLACE, type SearchPlace } from './places';
import { hasLiveSource } from './providers';
import type { InferredFilters } from './query';
import type { ListingFilters, ListingSourceKind } from './types';

/**
 * A fresh search at a place. Prices are entered in the place's usual
 * currency; for a place whose currency PROPORA does not know, in the
 * currency the user had (`currency`), never a guessed local one.
 */
export function defaultFilters(place: SearchPlace, currency = 'EUR'): ListingFilters {
  const at = normalizePlace(place);
  return { place: at, currency: currencyForPlace(at) ?? currency, bedrooms: [], parking: 'any', sort: 'price_asc' };
}

/** Live listings when a live source covers the place; otherwise the labelled example selection, where there is one. */
export function defaultMode(place: SearchPlace): ListingSourceKind {
  return hasLiveSource(place) ? 'live' : 'demo';
}

/**
 * The sample search an earlier preview build saved on first start. A device
 * that still holds it, untouched, starts again as a first-time user.
 */
const OLD_SAMPLE_SEARCH = JSON.stringify({
  market: 'sofia',
  currency: 'EUR',
  bedrooms: ['1', '2'],
  parking: 'any',
  sort: 'price_asc',
  propertyType: 'apartment',
  minPrice: '100000',
  maxPrice: '150000',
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
  /** Searches another place with the same preferences; the price range keeps its currency. */
  openPlace(place: SearchPlace): void;
  reset(): void;
}

export const useListingSearchStore = create<ListingSearchState>()(
  persist(
    (set, get) => ({
      mode: defaultMode(TEST_PLACE),
      filters: defaultFilters(TEST_PLACE),
      query: '',
      seeded: false,
      setMode: (mode) => set({ mode }),
      setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch }, seeded: true })),
      replaceFilters: (filters) => set({ filters, seeded: true }),
      applyInferred: (inferred) =>
        set((s) => ({
          filters: {
            ...defaultFilters(inferred.place ?? s.filters.place, s.filters.currency),
            sort: s.filters.sort,
            ...inferred,
            ...(inferred.place ? { place: normalizePlace(inferred.place) } : {}),
          },
          seeded: true,
        })),
      setQuery: (query) => set({ query }),
      openPlace: (place) => {
        const { filters } = get();
        if (samePlace(filters.place, place)) return;
        const at = normalizePlace(place);
        // A price range means what the user said, in their currency; without one, prices follow the new place.
        const ranged = !!(filters.minPrice || filters.maxPrice);
        const currency = ranged ? filters.currency : (currencyForPlace(at) ?? filters.currency);
        set({ filters: { ...filters, place: at, currency }, mode: defaultMode(at), seeded: true });
      },
      reset: () => set((s) => ({ filters: defaultFilters(s.filters.place, s.filters.currency), query: '', seeded: true })),
    }),
    {
      name: 'propora.search',
      storage: persistStorage,
      version: 3,
      // Only the preferences are saved; the mode follows the sources available at start.
      partialize: (s) => ({ filters: s.filters, seeded: s.seeded }),
      migrate: (persisted, version) => {
        const saved = persisted as { filters?: ListingFilters & { market?: string }; seeded?: boolean } | undefined;
        if (version < 2 && saved?.filters && JSON.stringify(saved.filters) === OLD_SAMPLE_SEARCH) {
          return { filters: defaultFilters(TEST_PLACE), seeded: false };
        }
        // Before version 3 every search was in Sofia, the only market then.
        if (version < 3 && saved?.filters) {
          const { market: _market, ...rest } = saved.filters;
          return { filters: { ...rest, place: rest.place ?? TEST_PLACE }, seeded: saved.seeded ?? false };
        }
        return saved as { filters: ListingFilters; seeded: boolean };
      },
    },
  ),
);
