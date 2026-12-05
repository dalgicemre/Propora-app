/**
 * Where listings come from. Demo and live sources are kept apart: a search
 * runs in one mode only, so example listings can never appear among live
 * properties for sale.
 *
 * Without a live source the app searches the fixed example selection: four
 * real Sofia listings copied once from Bulgarian Properties, labelled on every
 * screen as a fixed copy that is not a live search. The made-up demo listings
 * stay readable by id, for listings saved or analysed before, and as test data.
 *
 * The live provider reads a licensed agency feed through the `listings-feed`
 * Supabase Edge Function, so the feed's address and credentials stay on the
 * server. It is switched on with EXPO_PUBLIC_LIVE_LISTINGS=on once the feed
 * agreement is signed and the function's secrets are set; until then live
 * mode says that no source is connected. See docs/DATA_PROVIDERS.md.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { callFunction } from '@/data/functions';
import { isSupabaseConfigured } from '@/data/supabase';
import { useSettings } from '@/stores/settings';

import { SOFIA_DEMO_LISTINGS, DEMO_SOURCE } from './demo/sofia';
import { DEMO_AGENCY_SOURCE, SOFIA_DEMO_AGENCY_LISTINGS } from './demo/sofiaAgency';
import { REFERENCE_SOURCE, SOFIA_REFERENCE_LISTINGS } from './demo/sofiaReference';
import { SOFIA_DEMO_RENTALS } from './demo/sofiaRentals';
import { dedupeListings } from './dedupe';
import { filterListings } from './filter';
import type { Listing, ListingFilters, ListingSearchResult, ListingSource, ListingSourceKind, RentalListing } from './types';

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
  /** Flats for rent in the market: the evidence for rent estimates. */
  rentals(market: string): Promise<readonly RentalListing[]>;
}

/** The fixed example selection: real listings copied once, never a live search. */
const referenceSofia: ListingsProvider = {
  source: REFERENCE_SOURCE,
  markets: ['sofia'],
  search: async (market) => SOFIA_REFERENCE_LISTINGS.filter((l) => l.market === market),
  get: async (id) => SOFIA_REFERENCE_LISTINGS.find((l) => l.id === id),
  rentals: async () => [],
};

/**
 * Made-up listings and rents. Searches no longer list them; they are read by
 * id (for listings saved or analysed before) and the made-up rents stay the
 * labelled sample evidence for the example yield estimate.
 */
const demoSofia: ListingsProvider = {
  source: DEMO_SOURCE,
  markets: ['sofia'],
  search: async () => [],
  get: async (id) => SOFIA_DEMO_LISTINGS.find((l) => l.id === id),
  rentals: async (market) => SOFIA_DEMO_RENTALS.filter((r) => r.market === market),
};

const demoSofiaAgency: ListingsProvider = {
  source: DEMO_AGENCY_SOURCE,
  markets: ['sofia'],
  search: async () => [],
  get: async (id) => SOFIA_DEMO_AGENCY_LISTINGS.find((l) => l.id === id),
  rentals: async () => [],
};

export const LIVE_SOURCE_ERRORS = ['not_configured', 'signed_out', 'unavailable', 'invalid_response'] as const;
export type LiveSourceErrorCode = (typeof LIVE_SOURCE_ERRORS)[number];

/** Why live listings could not be loaded; shown to the user in plain words. */
export class LiveSourceError extends Error {
  constructor(readonly code: LiveSourceErrorCode) {
    super(code);
  }
}

/** Why a live search failed, for the message shown to the user. */
export function liveErrorCodeOf(error: unknown): LiveSourceErrorCode {
  return error instanceof LiveSourceError ? error.code : 'unavailable';
}

/** The listings-feed function's error codes, in the app's terms. */
function liveErrorCode(code: string): LiveSourceErrorCode {
  if (code === 'not_configured' || code === 'signed_out') return code;
  if (code === 'invalid_feed') return 'invalid_response';
  return 'unavailable';
}

interface FeedResponse {
  readonly listings?: readonly Listing[];
  readonly rentals?: readonly RentalListing[];
  readonly error?: string;
}

/** Keeps only entries that carry what every live listing must have: a link, a price and when it was read. */
function isLiveListing(l: Listing | RentalListing): boolean {
  return l.source?.kind === 'live' && typeof l.url === 'string' && /^https:\/\//.test(l.url) && typeof l.retrievedAt === 'string';
}

const feedCache = new Map<string, Promise<FeedResponse>>();

async function readFeed(market: string): Promise<FeedResponse> {
  const cached = feedCache.get(market);
  if (cached) return cached;
  const request = callFunction<FeedResponse>('listings-feed', { market }).then((answer) => {
    if (!answer.ok) throw new LiveSourceError(liveErrorCode(answer.code));
    if (!Array.isArray(answer.data.listings)) throw new LiveSourceError('invalid_response');
    return answer.data;
  });
  feedCache.set(market, request);
  // A failed read is retried on the next search; a good one is kept for a minute.
  request.then(
    () => setTimeout(() => feedCache.delete(market), 60_000),
    () => feedCache.delete(market),
  );
  return request;
}

/** The licensed agency feed for Sofia, read on the server by the listings-feed Edge Function. */
const liveSofiaFeed: ListingsProvider = {
  source: { id: 'feed', name: 'Agency feed', kind: 'live' },
  markets: ['sofia'],
  search: async (market) => ((await readFeed(market)).listings ?? []).filter(isLiveListing),
  get: async (id) => {
    const listings = (await readFeed('sofia')).listings ?? [];
    return listings.filter(isLiveListing).find((l) => l.id === id);
  },
  rentals: async (market) => ((await readFeed(market)).rentals ?? []).filter(isLiveListing),
};

export const LIVE_LISTINGS_ENABLED = isSupabaseConfigured && process.env.EXPO_PUBLIC_LIVE_LISTINGS === 'on';

const PROVIDERS: Readonly<Record<ListingSourceKind, readonly ListingsProvider[]>> = {
  demo: [referenceSofia, demoSofia, demoSofiaAgency],
  // Licensed live sources only (see docs/DATA_PROVIDERS.md).
  live: LIVE_LISTINGS_ENABLED ? [liveSofiaFeed] : [],
};

export function providersFor(mode: ListingSourceKind, market?: string): readonly ListingsProvider[] {
  return PROVIDERS[mode].filter((p) => market === undefined || p.markets.includes(market));
}

export function hasLiveSource(market: string): boolean {
  return providersFor('live', market).length > 0;
}

/** Every listing of a market in one mode, the same home at several sources shown once. */
export async function searchListings(mode: ListingSourceKind, market: string): Promise<readonly Listing[]> {
  const lists = await Promise.all(providersFor(mode, market).map((p) => p.search(market)));
  // A provider of one mode must never return listings of the other.
  return dedupeListings(lists.flat().filter((l) => l.source.kind === mode));
}

export async function getListing(id: string): Promise<Listing | undefined> {
  for (const mode of ['live', 'demo'] as const) {
    for (const p of providersFor(mode)) {
      if (!id.startsWith(`${p.source.id}:`)) continue;
      const l = await p.get(id);
      if (!l) continue;
      // As the search shows it, with the other sources of the same home.
      const shown = (await searchListings(mode, l.market)).find((x) => x.id === id);
      return shown ?? l;
    }
  }
  return undefined;
}

export async function searchRentals(mode: ListingSourceKind, market: string): Promise<readonly RentalListing[]> {
  const lists = await Promise.all(providersFor(mode, market).map((p) => p.rentals(market)));
  // Demo rents are never evidence for a live listing, and the other way round.
  return lists.flat().filter((r) => r.source.kind === mode);
}

export interface ListingSearch extends ListingSearchResult {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  /** Number of listings in the market before filters. */
  readonly total: number;
  /** Every listing of the market before filters. */
  readonly all: readonly Listing[];
  readonly refetch: () => void;
}

/** All listings of a market in one mode. Fetched by market, so changing a filter needs no new request. */
export function useMarketListings(mode: ListingSourceKind, market: string) {
  return useQuery({
    queryKey: ['listings', mode, market],
    queryFn: () => searchListings(mode, market),
    staleTime: 5 * 60_000,
  });
}

export function useMarketRentals(mode: ListingSourceKind, market: string) {
  return useQuery({
    queryKey: ['rentals', mode, market],
    queryFn: () => searchRentals(mode, market),
    staleTime: 5 * 60_000,
  });
}

const NO_LISTINGS: readonly Listing[] = [];

export function useListingSearch(mode: ListingSourceKind, filters: ListingFilters): ListingSearch {
  const rates = useSettings((s) => s.fxRates);
  const query = useMarketListings(mode, filters.market);
  const result = useMemo(
    () => (query.data ? filterListings(query.data, filters, rates) : { items: [], missingRates: [] }),
    [query.data, filters, rates],
  );
  return {
    ...result,
    total: query.data?.length ?? 0,
    all: query.data ?? NO_LISTINGS,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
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
