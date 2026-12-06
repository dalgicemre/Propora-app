/**
 * Live search as the app sees it: the listings-feed function's answer, with
 * each source's status, for Sofia and Plovdiv. The function is stubbed here
 * (its own tests read the sources); every listing below is made up.
 */
import type { Listing, PlaceListings, SourceReport } from '../types';

type Providers = typeof import('../providers');

const SOFIA = { city: 'Sofia', country: 'BG' };
const PLOVDIV = { city: 'Plovdiv', country: 'BG' };

const listing = (city: string, id: string, change: Partial<Listing> = {}): Listing => ({
  id: `bcpea:${id}`,
  source: { id: 'bcpea', name: 'BCPEA public sales register', kind: 'live', terms: { show: ['price', 'facts'] } },
  externalId: id,
  url: `https://sales.bcpea.org/properties/${id}`,
  title: 'Двустаен апартамент',
  propertyType: 'apartment',
  market: city.toLowerCase(),
  country: 'BG',
  city,
  price: '98400.00',
  currency: 'EUR',
  bedrooms: 1,
  parking: 'not_stated',
  photos: [],
  retrievedAt: '2026-12-06T10:00:00.000Z',
  ...change,
});

const report = (status: string, count = 0) => ({ id: 'bcpea', name: 'BCPEA public sales register', website: 'https://sales.bcpea.org', status, checkedAt: '2026-12-06T10:00:00.000Z', count });

/** The answers the stubbed function gives, by city. */
let answers: Record<string, { status: number; body: unknown }> = {};
const requests: unknown[] = [];

/** The stubbed function: answers by city from `answers`. */
const stub = jest.fn(async (_url: unknown, init?: { body?: string }) => {
  const body = JSON.parse(init?.body ?? '{}') as { city: string };
  requests.push(body);
  const answer = answers[body.city] ?? { status: 502, body: { error: 'feed_unavailable' } };
  return { ok: answer.status === 200, status: answer.status, json: async () => answer.body } as Response;
});

/** The providers as the app loads them with live search on, pointed at the stub. */
function loadProviders(): Providers {
  let mod: Providers | undefined;
  jest.isolateModules(() => {
    // The providers read the environment when loaded, so each test loads them afresh.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('../providers') as Providers;
  });
  // Loading Expo's modules installs its own fetch, so the stub goes in afterwards.
  Object.defineProperty(globalThis, 'fetch', { value: stub, configurable: true, writable: true });
  return mod!;
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_LIVE_LISTINGS = 'on';
  process.env.EXPO_PUBLIC_LISTINGS_ENDPOINT = 'http://127.0.0.1:8000/';
  requests.length = 0;
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_LIVE_LISTINGS;
  delete process.env.EXPO_PUBLIC_LISTINGS_ENDPOINT;
});

describe('live search', () => {
  it('covers Sofia and Plovdiv through the same function, asking by city', async () => {
    answers = {
      Sofia: { status: 200, body: { sources: [report('ok', 1)], listings: [listing('Sofia', '1')], rentals: [] } },
      Plovdiv: { status: 200, body: { sources: [report('ok', 1)], listings: [listing('Plovdiv', '2')], rentals: [] } },
    };
    const p = loadProviders();
    expect(p.LIVE_LISTINGS_ENABLED).toBe(true);
    expect(p.placeCoverage('live', PLOVDIV)).toBe('live');
    expect(p.placesWithListings('live')).toEqual([SOFIA, PLOVDIV]);
    const plovdiv = await p.searchPlace('live', PLOVDIV);
    expect(plovdiv.listings.map((l) => l.id)).toEqual(['bcpea:2']);
    expect(requests).toEqual([{ city: 'Plovdiv', country: 'BG' }]);
    expect(plovdiv.sources).toEqual<SourceReport[]>([{ ...report('ok', 1), city: 'Plovdiv', status: 'ok' }]);
  });

  it('shows what the sources that answered gave, and reports the one that failed', async () => {
    answers = {
      Sofia: {
        status: 200,
        body: { sources: [report('ok', 1), { id: 'feed', name: 'Agency feed', status: 'failed', count: 0 }], listings: [listing('Sofia', '1')], rentals: [] },
      },
    };
    const result: PlaceListings = await loadProviders().searchPlace('live', SOFIA);
    expect(result.listings).toHaveLength(1);
    expect(result.sources.map((s) => [s.id, s.status])).toEqual([
      ['bcpea', 'ok'],
      ['feed', 'failed'],
    ]);
  });

  it('calls it an outage when every source failed, and says how each answered', async () => {
    answers = { Sofia: { status: 200, body: { sources: [report('failed')], listings: [], rentals: [] } } };
    const p = loadProviders();
    const error = await p.searchPlace('live', SOFIA).catch((e: unknown) => e);
    expect(p.liveErrorCodeOf(error)).toBe('unavailable');
    expect(p.liveErrorSourcesOf(error).map((s) => [s.id, s.city, s.status])).toEqual([['bcpea', 'Sofia', 'failed']]);
  });

  it('calls it an outage when the function itself does not answer', async () => {
    answers = {};
    const p = loadProviders();
    const error = await p.searchPlace('live', SOFIA).catch((e: unknown) => e);
    expect(p.liveErrorCodeOf(error)).toBe('unavailable');
  });

  it('returns no listings, and no error, when every source answered with nothing', async () => {
    answers = { Plovdiv: { status: 200, body: { sources: [report('ok', 0)], listings: [], rentals: [] } } };
    const result = await loadProviders().searchPlace('live', PLOVDIV);
    expect(result).toEqual({ listings: [], sources: [{ ...report('ok', 0), city: 'Plovdiv' }] });
  });

  it('keeps nothing that is not a live listing with a link, and nothing from another city', async () => {
    answers = {
      Sofia: {
        status: 200,
        body: {
          sources: [report('ok', 3)],
          listings: [listing('Sofia', '1'), listing('Sofia', '2', { url: 'http://insecure.example.com/2' }), listing('Plovdiv', '3')],
          rentals: [],
        },
      },
    };
    const result = await loadProviders().searchPlace('live', SOFIA);
    expect(result.listings.map((l) => l.id)).toEqual(['bcpea:1']);
  });

  it('opens a live listing by its id', async () => {
    answers = { Sofia: { status: 200, body: { sources: [report('ok', 1)], listings: [listing('Sofia', '7')], rentals: [] } } };
    expect((await loadProviders().getListing('bcpea:7'))?.url).toBe('https://sales.bcpea.org/properties/7');
  });
});
