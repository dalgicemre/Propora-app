/**
 * Where listings come from. Demo and live sources are kept apart: a search
 * runs in one mode only, so example listings can never appear among live
 * properties for sale.
 *
 * Demo mode searches the fixed example selection: four real Sofia listings
 * copied once from Bulgarian Properties, labelled on every screen as a fixed
 * copy that is not a live search. The made-up demo listings stay readable by
 * id, for listings saved or analysed before, and as test data.
 *
 * Live mode asks the `listings-feed` Supabase Edge Function, which reads
 * every source that covers the city on the server (so no source address or
 * credential is in the app) and says how each source answered. It is switched
 * on with EXPO_PUBLIC_LIVE_LISTINGS=on. For a local preview without Supabase,
 * EXPO_PUBLIC_LISTINGS_ENDPOINT points the app at the function served on the
 * developer's machine (npm run serve:listings). See docs/DATA_PROVIDERS.md.
 *
 * The user can search any place in the world. Each provider states the areas
 * it covers; a place no provider covers gets no listings and a plain answer
 * that no source is connected there, never listings from elsewhere.
 */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { callFunction, type FunctionAnswer } from '@/data/functions';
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
import type { Listing, ListingFilters, ListingSearchResult, ListingSource, ListingSourceKind, PlaceListings, RentalListing, SourceReport } from './types';

export interface ListingsProvider {
  readonly source: ListingSource;
  /** The areas this provider has listings in: cities, or whole countries. */
  readonly areas: readonly SearchPlace[];
  /**
   * Listings for sale at a place. Filters are applied on the device. A large
   * live source will need filtering on the server: then pass the filters here
   * and add them to the query key in useListingSearch.
   */
  search(place: SearchPlace): Promise<ProviderAnswer>;
  /** Whether a listing id is one of this provider's. */
  owns(id: string): boolean;
  get(id: string): Promise<Listing | undefined>;
  /** Flats for rent at the place: the evidence for rent estimates. */
  rentals(place: SearchPlace): Promise<readonly RentalListing[]>;
}

/** A provider's listings at a place, and how each live source behind it answered. */
export interface ProviderAnswer {
  readonly listings: readonly Listing[];
  readonly sources: readonly SourceReport[];
}

const listed = (listings: readonly Listing[]): ProviderAnswer => ({ listings, sources: [] });
const ownedBy = (sourceId: string) => (id: string) => id.startsWith(`${sourceId}:`);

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
  search: async (place) => listed(SOFIA_REFERENCE_LISTINGS.filter((l) => isInPlace(l, place))),
  owns: ownedBy(REFERENCE_SOURCE.id),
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
  search: async () => listed([]),
  owns: ownedBy(DEMO_SOURCE.id),
  get: async (id) => SOFIA_DEMO_LISTINGS.find((l) => l.id === id),
  rentals: async (place) => SOFIA_DEMO_RENTALS.filter((r) => isInPlace({ city: r.city, country: 'BG' }, place)),
};

const demoSofiaAgency: ListingsProvider = {
  source: DEMO_AGENCY_SOURCE,
  areas: SOFIA_AREAS,
  search: async () => listed([]),
  owns: ownedBy(DEMO_AGENCY_SOURCE.id),
  get: async (id) => SOFIA_DEMO_AGENCY_LISTINGS.find((l) => l.id === id),
  rentals: async () => [],
};

export const LIVE_SOURCE_ERRORS = ['not_configured', 'signed_out', 'unavailable', 'invalid_response'] as const;
export type LiveSourceErrorCode = (typeof LIVE_SOURCE_ERRORS)[number];

/** Why live listings could not be loaded; shown to the user in plain words, with each source's answer when known. */
export class LiveSourceError extends Error {
  constructor(
    readonly code: LiveSourceErrorCode,
    readonly sources: readonly SourceReport[] = [],
  ) {
    super(code);
  }
}

/** Why a live search failed, for the message shown to the user. */
export function liveErrorCodeOf(error: unknown): LiveSourceErrorCode {
  return error instanceof LiveSourceError ? error.code : 'unavailable';
}

/** How each source answered a live search that failed, when the sources were reached. */
export function liveErrorSourcesOf(error: unknown): readonly SourceReport[] {
  return error instanceof LiveSourceError ? error.sources : [];
}

/** The listings-feed function's error codes, in the app's terms. */
function liveErrorCode(code: string): LiveSourceErrorCode {
  if (code === 'not_configured' || code === 'signed_out') return code;
  if (code === 'invalid_feed') return 'invalid_response';
  return 'unavailable';
}

/** The cities the live search covers: the listings-feed function's markets. */
export const LIVE_AREAS: readonly SearchPlace[] = [TEST_PLACE, { city: 'Plovdiv', country: 'BG' }];
/** The ids of the sources the function reads (bcpea: the bailiffs' register; feed: a licensed agency feed). */
const LIVE_SOURCE_IDS = ['bcpea', 'feed'];

interface FeedSourceReport {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly website?: unknown;
  readonly status?: unknown;
  readonly checkedAt?: unknown;
  readonly count?: unknown;
}

interface FeedResponse {
  readonly sources?: readonly FeedSourceReport[];
  readonly listings?: readonly Listing[];
  readonly rentals?: readonly RentalListing[];
  readonly error?: string;
}

/** Keeps only entries that carry what every live listing must have: a link, a price and when it was read. */
function isLiveListing(l: Listing | RentalListing): boolean {
  return l.source?.kind === 'live' && typeof l.url === 'string' && /^https:\/\//.test(l.url) && typeof l.retrievedAt === 'string';
}

/** The function's report of each source, kept only when it is well formed. */
function reportsOf(answer: FeedResponse, city: string): SourceReport[] {
  if (!Array.isArray(answer.sources)) return [];
  return answer.sources.flatMap((s): SourceReport[] => {
    if (typeof s.id !== 'string' || typeof s.name !== 'string') return [];
    if (s.status !== 'ok' && s.status !== 'stale' && s.status !== 'failed') return [];
    return [
      {
        id: s.id,
        name: s.name,
        city,
        status: s.status,
        count: typeof s.count === 'number' ? s.count : 0,
        ...(typeof s.website === 'string' && /^https:\/\//.test(s.website) ? { website: s.website } : {}),
        ...(typeof s.checkedAt === 'string' ? { checkedAt: s.checkedAt } : {}),
      },
    ];
  });
}

/**
 * Where the app asks for live listings: the Edge Function, or for a local
 * preview the function served on this machine. Either way the sources are
 * read on the server.
 */
const LOCAL_LISTINGS_ENDPOINT = process.env.EXPO_PUBLIC_LISTINGS_ENDPOINT?.trim() || undefined;

async function postJson<T>(url: string, body: unknown): Promise<FunctionAnswer<T>> {
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = (await response.json().catch(() => undefined)) as (T & { error?: unknown }) | undefined;
    if (response.ok && data) return { ok: true, data };
    return { ok: false, status: response.status, code: typeof data?.error === 'string' ? data.error : 'unavailable' };
  } catch {
    return { ok: false, code: 'unavailable' };
  }
}

/** A minute: a good answer is reused for this long, so a new filter needs no new request. */
const FEED_REUSE_MS = 60_000;
const feedCache = new Map<string, { readonly at: number; readonly request: Promise<FeedResponse> }>();

/** One city's live listings. A request in progress is shared; a good answer is kept for a minute, a failed one is not kept. */
async function readFeed(area: SearchPlace): Promise<FeedResponse> {
  const key = placeKey(area);
  const cached = feedCache.get(key);
  if (cached && Date.now() - cached.at < FEED_REUSE_MS) return cached.request;
  const body = { city: area.city, country: area.country };
  const call = LOCAL_LISTINGS_ENDPOINT ? postJson<FeedResponse>(LOCAL_LISTINGS_ENDPOINT, body) : callFunction<FeedResponse>('listings-feed', body);
  const request = call.then((answer) => {
    if (!answer.ok) throw new LiveSourceError(liveErrorCode(answer.code));
    if (!Array.isArray(answer.data.listings)) throw new LiveSourceError('invalid_response');
    return answer.data;
  });
  const entry = { at: Date.now(), request };
  feedCache.set(key, entry);
  request.catch(() => {
    if (feedCache.get(key) === entry) feedCache.delete(key);
  });
  return request;
}

/**
 * Every live source, read on the server for each city it covers. A city whose
 * request failed is reported as failed; the other cities still answer.
 */
const liveSources: ListingsProvider = {
  source: { id: 'live', name: 'Live sources', kind: 'live' },
  areas: LIVE_AREAS,
  search: async (place) => {
    const areas = LIVE_AREAS.filter((a) => overlaps(a, place));
    const reads = await Promise.allSettled(areas.map(readFeed));
    const failed = reads.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed && reads.every((r) => r.status === 'rejected')) throw failed.reason;
    const listings: Listing[] = [];
    const sources: SourceReport[] = [];
    reads.forEach((r, i) => {
      const city = areas[i]?.city ?? '';
      if (r.status === 'fulfilled') {
        listings.push(...(r.value.listings ?? []).filter(isLiveListing).filter((l) => isInPlace(l, place)));
        sources.push(...reportsOf(r.value, city));
      } else {
        sources.push({ id: 'listings-feed', name: 'listings-feed', city, status: 'failed', count: 0 });
      }
    });
    return { listings, sources };
  },
  owns: (id) => LIVE_SOURCE_IDS.some((s) => id.startsWith(`${s}:`)),
  get: async (id) => {
    for (const area of LIVE_AREAS) {
      const found = ((await readFeed(area).catch(() => undefined))?.listings ?? []).filter(isLiveListing).find((l) => l.id === id);
      if (found) return found;
    }
    return undefined;
  },
  rentals: async (place) => {
    const areas = LIVE_AREAS.filter((a) => overlaps(a, place));
    const reads = await Promise.all(areas.map((a) => readFeed(a).catch(() => undefined)));
    return reads
      .flatMap((r) => r?.rentals ?? [])
      .filter(isLiveListing)
      .filter((r) => isInPlace({ city: r.city, country: 'BG' }, place));
  },
};

export const LIVE_LISTINGS_ENABLED = (isSupabaseConfigured || !!LOCAL_LISTINGS_ENDPOINT) && process.env.EXPO_PUBLIC_LIVE_LISTINGS === 'on';

const PROVIDERS: Readonly<Record<ListingSourceKind, readonly ListingsProvider[]>> = {
  demo: [referenceSofia, demoSofia, demoSofiaAgency],
  // Licensed live sources only (see docs/DATA_PROVIDERS.md).
  live: LIVE_LISTINGS_ENABLED ? [liveSources] : [],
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

/**
 * Every listing at a place in one mode, the same home at several sources
 * shown once, and how each live source answered. When every live source
 * failed that is an outage, not a search with no matches: it throws.
 */
export async function searchPlace(mode: ListingSourceKind, place: SearchPlace): Promise<PlaceListings> {
  const answers = await Promise.all(providersFor(mode, place).map((p) => p.search(place)));
  const sources = answers.flatMap((a) => a.sources);
  if (mode === 'live' && sources.length && sources.every((s) => s.status === 'failed')) throw new LiveSourceError('unavailable', sources);
  // A provider of one mode must never return listings of the other, nor listings outside the place,
  // and nothing a source's terms do not allow reaches a screen.
  const listings = dedupeListings(
    answers
      .flatMap((a) => a.listings)
      .filter((l) => l.source.kind === mode && isInPlace(l, place))
      .map(withinTerms),
  );
  return { listings, sources };
}

export async function searchListings(mode: ListingSourceKind, place: SearchPlace): Promise<readonly Listing[]> {
  return (await searchPlace(mode, place)).listings;
}

export async function getListing(id: string): Promise<Listing | undefined> {
  for (const mode of ['live', 'demo'] as const) {
    for (const p of providersFor(mode)) {
      if (!p.owns(id)) continue;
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
  /** How each live source answered. */
  readonly sources: readonly SourceReport[];
  readonly refetch: () => void;
}

/** The query for all listings at a place in one mode, with each live source's answer, shared by the screens and the assistant. */
export function placeListingsQuery(mode: ListingSourceKind, place: SearchPlace) {
  return queryOptions({ queryKey: ['listings', mode, placeKey(place)], queryFn: () => searchPlace(mode, place), staleTime: 5 * 60_000 });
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
const NO_SOURCES: readonly SourceReport[] = [];

export function useListingSearch(mode: ListingSourceKind, filters: ListingFilters): ListingSearch {
  const rates = useSettings((s) => s.fxRates);
  const query = usePlaceListings(mode, filters.place);
  const all = query.data?.listings ?? NO_LISTINGS;
  const result = useMemo(() => filterListings(all, filters, rates), [all, filters, rates]);
  return {
    ...result,
    total: all.length,
    all,
    sources: query.data?.sources ?? NO_SOURCES,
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
