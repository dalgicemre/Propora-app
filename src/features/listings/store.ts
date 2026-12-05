/**
 * The current property search: mode (demo or live), filters and the
 * plain-language query.
 *
 * The filters are the user's saved search preferences: they are kept on the
 * device, so Discover opens on listings that fit them. Before anything is
 * saved they start from the investor profile, or, while only demo listings
 * exist, from a labelled sample search (see `SAMPLE_PREFERENCES`).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { InvestorProfile } from '@/stores/profile';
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
 * The search the design preview opens with while only demo listings exist:
 * a flat in Sofia for €100,000–€150,000, Turkish 1+1 or 2+1, to rent out.
 * Screens call it a sample until the user changes it.
 */
export const SAMPLE_PREFERENCES: ListingFilters = {
  ...defaultFilters(PILOT_MARKET.id),
  propertyType: 'apartment',
  minPrice: '100000',
  maxPrice: '150000',
  bedrooms: ['1', '2'],
  roomRequest: { text: '1+1 / 2+1', convention: 'tr_plus' },
  purpose: 'rental',
};

/** Budget bands from onboarding, as a price range (the band is in the reporting currency). */
const BUDGET_RANGES: Readonly<Record<NonNullable<InvestorProfile['budget']>, readonly [string | undefined, string | undefined]>> = {
  under_100k: [undefined, '100000'],
  '100k_250k': ['100000', '250000'],
  '250k_500k': ['250000', '500000'],
  '500k_1m': ['500000', '1000000'],
  '1m_5m': ['1000000', '5000000'],
  over_5m: ['5000000', undefined],
};

/**
 * First preferences for a user with a live source and nothing saved yet,
 * from what they said in onboarding. Only what the profile states is used:
 * the budget only when it is in the market's currency, a property type only
 * when exactly one was chosen.
 */
export function preferencesFromProfile(profile: InvestorProfile, reportingCurrency: string, marketId = PILOT_MARKET.id): ListingFilters {
  const base = defaultFilters(marketId);
  const range = profile.budget && reportingCurrency === base.currency ? BUDGET_RANGES[profile.budget] : undefined;
  const type = profile.propertyTypes.length === 1 ? profile.propertyTypes[0] : undefined;
  const rental = profile.objectives.includes('rental_income');
  const ownUse = profile.objectives.includes('own_use');
  return {
    ...base,
    ...(type ? { propertyType: type } : {}),
    ...(range?.[0] ? { minPrice: range[0] } : {}),
    ...(range?.[1] ? { maxPrice: range[1] } : {}),
    ...(rental !== ownUse ? { purpose: rental ? ('rental' as const) : ('own_use' as const) } : {}),
  };
}

export function isSamplePreferences(f: ListingFilters): boolean {
  return JSON.stringify(f) === JSON.stringify(SAMPLE_PREFERENCES);
}

interface ListingSearchState {
  readonly mode: ListingSourceKind;
  readonly filters: ListingFilters;
  readonly query: string;
  /** Preferences have been set up on this device (from the profile, the sample or the user). */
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
  /** Sets the first preferences once, when nothing has been saved yet. */
  seed(filters: ListingFilters): void;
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
      seed: (filters) => {
        if (!get().seeded) set({ filters, seeded: true });
      },
      reset: () => set((s) => ({ filters: defaultFilters(s.filters.market), query: '', seeded: true })),
    }),
    {
      name: 'propora.search',
      storage: persistStorage,
      version: 1,
      // Only the preferences are saved; the mode follows the sources available at start.
      partialize: (s) => ({ filters: s.filters, seeded: s.seeded }),
    },
  ),
);
