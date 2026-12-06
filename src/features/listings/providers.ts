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
 *
 * The user can search any place in the world. Each provider states the areas
 * it covers; a place no provider covers gets no listings and a plain answer
 * that no source is connected there, never listings from elsewhere.
 */
import { queryOptions, useQuery } from '@tanstack/react-query';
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
import { isInPlace, placeKey, TEST_PLACE, type SearchPlace } from './places';
import { withinTerms } from './terms';
import type { Listing, ListingFilters, ListingSearchResult, ListingSource, ListingSourceKind, RentalListing } from './types';

export interface ListingsProvider {
  readonly source: ListingSource;
  /** The areas this provider has listings in: cities, or whole countries. */
  readonly areas: readonly SearchPlace[];
  /**
   * Listings for sale at a place. Filters are applied on the device. A large
   * live source will need filtering on the server: then pass the filters here
   * and add them to the query key in useListingSearch.
   */
  search(place: SearchPlace): Promise<readonly Listing[]>;
  get(id: string): Promise<Listing | undefined>;
  /** Flats for rent at the place: the evidence for rent estimates. */
  rentals(place: SearchPlace): Promise<readonly RentalListing[]>;
}

/** Whether a provider's area and the searched place overlap. */
function overlaps(area: SearchPlace, place: SearchPlace): boolean {
  // The area lies in the place: Sofia for a Sofia or a Bulgaria search.
  if (isInPlace(area, place)) return true;
  // The place lies in an area that is a whole country: any city of that country.
  return !area.city && !!area.country && isInPlace(place, { country: area.country });
}

const SOFIA_AREAS: readonly SearchPlace[] = [TEST_PLACE];

/** The fixed example selection: real listings copied once, never a live search. */
const referenceSofia: ListingsProvider = {
  source: REFERENCE_SOURCE,
  areas: SOFIA_AREAS,
  search: async (place) => SOFIA_REFERENCE_LISTINGS.filter((l) => isInPlace(l, place)),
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
  areas: SOFIA_AREAS,
  search: async () => [],
  get: async (id) => SOFIA_DEMO_LISTINGS.find((l) => l.id === id),
  rentals: async (place) => SOFIA_DEMO_RENTALS.filter((r) => isInPlace({ city: r.city, country: 'BG' }, place)),
};

const demoSofiaAgency: ListingsProvider = {
  source: DEMO_AGENCY_SOURCE,
  areas: SOFIA_AREAS,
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

/**
 * The licensed agency feed, read on the server by the listings-feed Edge
 * Function. The function serves Sofia only (it keeps the feed's Sofia
 * properties), so that is all this provider claims to cover.
 */
const liveSofiaFeed: ListingsProvider = {
  source: { id: 'feed', name: 'Agency feed', kind: 'live' },
  areas: SOFIA_AREAS,
  search: async (place) => ((await readFeed('sofia')).listings ?? []).filter(isLiveListing).filter((l) => isInPlace(l, place)),
  get: async (id) => {
    const listings = (await readFeed('sofia')).listings ?? [];
    return listings.filter(isLiveListing).find((l) => l.id === id);
  },
  rentals: async (place) =>
    ((await readFeed('sofia')).rentals ?? []).filter(isLiveListing).filter((r) => isInPlace({ city: r.city, country: 'BG' }, place)),
};

export const LIVE_LISTINGS_ENABLED = isSupabaseConfigured && process.env.EXPO_PUBLIC_LIVE_LISTINGS === 'on';

const PROVIDERS: Readonly<Record<ListingSourceKind, readonly ListingsProvider[]>> = {
  demo: [referenceSofia, demoSofia, demoSofiaAgency],
  // Licensed live sources only (see docs/DATA_PROVIDERS.md).
  live: LIVE_LISTINGS_ENABLED ? [liveSofiaFeed] : [],
};

export function providersFor(mode: ListingSourceKind, place?: SearchPlace): readonly ListingsProvider[] {
  return PROVIDERS[mode].filter((p) => place === undefined || p.areas.some((a) => overlaps(a, place)));
}

export function hasLiveSource(place: SearchPlace): boolean {
  return providersFor('live', place).length > 0;
}

/**
 * What PROPORA can show at a place: live listings, the labelled example
 * selection, or nothing because no source covers it. Made-up test listings
 * are never searched, so they never count.
 */
export type PlaceCoverage = 'live' | 'example' | 'none';

export function placeCoverage(mode: ListingSourceKind, place: SearchPlace): PlaceCoverage {
  const providers = providersFor(mode, place).filter((p) => p.source.kind === 'live' || p.source.fixedCopy);
  if (!providers.length) return 'none';
  return mode === 'live' ? 'live' : 'example';
}

/** The areas with a searchable source in a mode, for the place picker. */
export function placesWithListings(mode: ListingSourceKind): readonly SearchPlace[] {
  const out: SearchPlace[] = [];
  for (const p of PROVIDERS[mode]) {
    if (p.source.kind !== 'live' && !p.source.fixedCopy) continue;
    for (const a of p.areas) if (!out.some((x) => placeKey(x) === placeKey(a))) out.push(a);
  }
  return out;
}

/** Every listing at a place in one mode, the same home at several sources shown once. */
export async function searchListings(mode: ListingSourceKind, place: SearchPlace): Promise<readonly Listing[]> {
  const lists = await Promise.all(providersFor(mode, place).map((p) => p.search(place)));
  // A provider of one mode must never return listings of the other, nor listings outside the place,
  // and nothing a source's terms do not allow reaches a screen.
  return dedupeListings(
    lists
      .flat()
      .filter((l) => l.source.kind === mode && isInPlace(l, place))
      .map(withinTerms),
  );
}

export async function getListing(id: string): Promise<Listing | undefined> {
  for (const mode of ['live', 'demo'] as const) {
    for (const p of providersFor(mode)) {
      if (!id.startsWith(`${p.source.id}:`)) continue;
      const l = await p.get(id);
      if (!l) continue;
      // As the search shows it, with the other sources of the same home.
      const shown = (await searchListings(mode, { city: l.city, country: l.country })).find((x) => x.id === id);
      return shown ?? withinTerms(l);
    }
  }
  return undefined;
}

export async function searchRentals(mode: ListingSourceKind, place: SearchPlace): Promise<readonly RentalListing[]> {
  const lists = await Promise.all(providersFor(mode, place).map((p) => p.rentals(place)));
  // Demo rents are never evidence for a live listing, and the other way round.
  return lists.flat().filter((r) => r.source.kind === mode);
}

export interface ListingSearch extends ListingSearchResult {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  /** Number of listings at the place before filters. */
  readonly total: number;
  /** Every listing at the place before filters. */
  readonly all: readonly Listing[];
  readonly refetch: () => void;
}

/** The query for all listings at a place in one mode, shared by the screens and the assistant. */
export function placeListingsQuery(mode: ListingSourceKind, place: SearchPlace) {
  return queryOptions({ queryKey: ['listings', mode, placeKey(place)], queryFn: () => searchListings(mode, place), staleTime: 5 * 60_000 });
}

/** All listings at a place in one mode. Fetched by place, so changing a filter needs no new request. */
export function usePlaceListings(mode: ListingSourceKind, place: SearchPlace) {
  return useQuery(placeListingsQuery(mode, place));
}

export function usePlaceRentals(mode: ListingSourceKind, place: SearchPlace) {
  return useQuery({
    queryKey: ['rentals', mode, placeKey(place)],
    queryFn: () => searchRentals(mode, place),
    staleTime: 5 * 60_000,
  });
}

const NO_LISTINGS: readonly Listing[] = [];

export function useListingSearch(mode: ListingSourceKind, filters: ListingFilters): ListingSearch {
  const rates = useSettings((s) => s.fxRates);
  const query = usePlaceListings(mode, filters.place);
  const result = useMemo(
    () => (query.data ? filterListings(query.data, filters, rates) : { items: [], missingRates: [], unpriced: 0 }),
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
