/**
 * Where listings come from. Demo and live sources are kept apart: a search
 * runs in one mode only, so made-up demo listings can never appear among
 * real properties for sale.
 *
 * No live source is connected yet. A live provider must use a source that
 * allows its listings to be shown inside the app (a licensed feed or partner
 * API, never scraping) and must call it from a Supabase Edge Function so the
 * API key stays on the server. See docs/DATA_PROVIDERS.md.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSettings } from '@/stores/settings';

import { SOFIA_DEMO_LISTINGS, DEMO_SOURCE } from './demo/sofia';
import { filterListings } from './filter';
import type { Listing, ListingFilters, ListingSearchResult, ListingSource, ListingSourceKind } from './types';

export interface ListingsProvider {
  readonly source: ListingSource;
  /** Market ids this provider covers. */
  readonly markets: readonly string[];
  /**
   * Listings for sale in a market. Filters are applied on the device. A large
   * live source will need filtering on the server: then pass the filters here
   * and add them to the query key in useListingSearch.
   */
  search(market: string): Promise<readonly Listing[]>;
  get(id: string): Promise<Listing | undefined>;
}

const demoSofia: ListingsProvider = {
  source: DEMO_SOURCE,
  markets: ['sofia'],
  search: async (market) => SOFIA_DEMO_LISTINGS.filter((l) => l.market === market),
  get: async (id) => SOFIA_DEMO_LISTINGS.find((l) => l.id === id),
};

const PROVIDERS: Readonly<Record<ListingSourceKind, readonly ListingsProvider[]>> = {
  demo: [demoSofia],
  // Add licensed live sources here once an agreement is in place.
  live: [],
};

export function providersFor(mode: ListingSourceKind, market?: string): readonly ListingsProvider[] {
  return PROVIDERS[mode].filter((p) => market === undefined || p.markets.includes(market));
}

export function hasLiveSource(market: string): boolean {
  return providersFor('live', market).length > 0;
}

export async function searchListings(mode: ListingSourceKind, market: string): Promise<readonly Listing[]> {
  const lists = await Promise.all(providersFor(mode, market).map((p) => p.search(market)));
  // A provider of one mode must never return listings of the other.
  return lists.flat().filter((l) => l.source.kind === mode);
}

export async function getListing(id: string): Promise<Listing | undefined> {
  for (const mode of ['live', 'demo'] as const) {
    for (const p of providersFor(mode)) {
      if (!id.startsWith(`${p.source.id}:`)) continue;
      const l = await p.get(id);
      if (l) return l;
    }
  }
  return undefined;
}

export interface ListingSearch extends ListingSearchResult {
  readonly isLoading: boolean;
  readonly isError: boolean;
  /** Number of listings in the market before filters. */
  readonly total: number;
  readonly refetch: () => void;
}

export function useListingSearch(mode: ListingSourceKind, filters: ListingFilters): ListingSearch {
  const rates = useSettings((s) => s.fxRates);
  // Fetch by market; filters are applied below, so changing a filter needs no new request.
  const query = useQuery({
    queryKey: ['listings', mode, filters.market],
    queryFn: () => searchListings(mode, filters.market),
    staleTime: 5 * 60_000,
  });
  const result = useMemo(
    () => (query.data ? filterListings(query.data, filters, rates) : { items: [], missingRates: [] }),
    [query.data, filters, rates],
  );
  return {
    ...result,
    total: query.data?.length ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

export function useListing(id: string | undefined) {
  return useQuery({
    queryKey: ['listing', id],
    queryFn: async () => (id ? ((await getListing(id)) ?? null) : null),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}
