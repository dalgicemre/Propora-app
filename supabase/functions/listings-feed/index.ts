/**
 * Live listings for one city, from every source that covers it, read on the
 * server so the app never holds a source's address or credentials.
 *
 * Request: POST { "city": "Sofia", "country": "BG" } (or the older
 * { "market": "sofia" }). Cities: Sofia and Plovdiv (markets.ts).
 *
 * Answer: { market, sources, listings, rentals }. `sources` reports each
 * source on its own (ok, stale or failed, and when it last answered), so one
 * failing source never hides the others and the app can tell a search with
 * no matches from a source that is down.
 *
 * Sources:
 * - The bailiffs' public sales register (bcpea.ts): public by law, always on.
 * - A licensed agency feed in Kyero XML v3 (kyero.ts), when its secrets are set:
 *     LISTINGS_FEED_URL, LISTINGS_FEED_SOURCE_NAME (required)
 *     LISTINGS_FEED_MARKETS        cities it serves, e.g. "sofia,plovdiv" (default "sofia")
 *     LISTINGS_FEED_SOURCE_WEBSITE, LISTINGS_FEED_USERNAME / LISTINGS_FEED_PASSWORD,
 *     LISTINGS_FEED_PHOTOS=allowed (only if the agreement allows photos)
 *
 * Timing: LISTINGS_REFRESH_SECONDS (default 900): a source is read again at
 * most this often. LISTINGS_FRESH_HOURS (default 6): after a failed read, a
 * successful read this recent is still served, and reported as such.
 *
 * Signed-in users only, unless LISTINGS_ALLOW_ANONYMOUS=on (local preview).
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

import { BCPEA_SOURCE, readBcpea } from './bcpea.ts';
import { FeedFormatError, parseKyeroFeed, type FeedSource } from './kyero.ts';
import { MARKETS, marketFor, type Market } from './markets.ts';
import { searchMarket, type SourceAdapter } from './search.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX_PAGE_BYTES = 25 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 15_000;
const USER_AGENT = 'PROPORA-listing-check/1.0 (property search; reads public pages that robots.txt allows)';

const env = (name: string) => Deno.env.get(name)?.trim() || undefined;
const seconds = (name: string, fallback: number) => {
  const v = Number(env(name) ?? fallback);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** A page's text; undefined when the page is not there. Throws when the site does not answer. */
async function fetchText(url: string, headers: Record<string, string> = {}): Promise<string | undefined> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(PAGE_TIMEOUT_MS), redirect: 'follow' });
  if (response.status === 404 || response.status === 410) {
    await response.body?.cancel();
    return undefined;
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`answered ${response.status}`);
  }
  if (Number(response.headers.get('content-length') ?? '0') > MAX_PAGE_BYTES) throw new Error('too large');
  const text = await response.text();
  if (text.length > MAX_PAGE_BYTES) throw new Error('too large');
  return text;
}

const bcpea: SourceAdapter = {
  source: BCPEA_SOURCE,
  covers: () => true,
  read: (market) => readBcpea(market, (url) => fetchText(url), () => new Date()),
};

/** The licensed agency feed, when its secrets are set. */
function agencyFeed(): SourceAdapter | undefined {
  const url = env('LISTINGS_FEED_URL');
  const name = env('LISTINGS_FEED_SOURCE_NAME');
  if (!url || !/^https:\/\//i.test(url) || !name) return undefined;
  const website = env('LISTINGS_FEED_SOURCE_WEBSITE');
  const user = env('LISTINGS_FEED_USERNAME');
  const password = env('LISTINGS_FEED_PASSWORD');
  const markets = (env('LISTINGS_FEED_MARKETS') ?? 'sofia').split(',').map((m) => m.trim().toLowerCase());
  const source: FeedSource = { id: 'feed', name, kind: 'live', ...(website && /^https:\/\//i.test(website) ? { website } : {}) };
  const headers: Record<string, string> = { Accept: 'application/xml, text/xml', ...(user && password ? { Authorization: `Basic ${btoa(`${user}:${password}`)}` } : {}) };
  return {
    source,
    covers: (market: Market) => markets.includes(market.key),
    read: async (market: Market) => {
      const xml = await fetchText(url, headers);
      if (xml === undefined) throw new Error('feed missing');
      const feed = parseKyeroFeed(xml, { source, market, retrievedAt: new Date().toISOString(), photosAllowed: env('LISTINGS_FEED_PHOTOS') === 'allowed' });
      return { listings: feed.listings, rentals: feed.rentals, excluded: feed.excluded };
    },
  };
}

async function signedIn(req: Request): Promise<boolean> {
  if (env('LISTINGS_ALLOW_ANONYMOUS') === 'on') return true;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_ANON_KEY');
  if (!token || !url || !key) return false;
  const auth = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && !!data.user;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!(await signedIn(req))) return json(401, { error: 'signed_out' });

  let body: { city?: unknown; country?: unknown; market?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json(400, { error: 'invalid_request' });
  }
  const market = marketFor(body);
  if (!market) return json(400, { error: 'unsupported_market', markets: Object.values(MARKETS).map((m) => ({ city: m.city, country: m.country })) });

  const adapters = [bcpea, agencyFeed()].filter((a): a is SourceAdapter => !!a);
  try {
    const result = await searchMarket(market, adapters, {
      now: () => new Date(),
      refreshMs: seconds('LISTINGS_REFRESH_SECONDS', 900) * 1000,
      freshMs: seconds('LISTINGS_FRESH_HOURS', 6) * 3_600_000,
      timeoutMs: 90_000,
    });
    return json(200, { market: { key: market.key, city: market.city, country: market.country }, ...result });
  } catch (e) {
    console.error('listings-feed: search failed', e instanceof FeedFormatError ? 'format' : '', e instanceof Error ? e.message : '');
    return json(502, { error: 'feed_unavailable' });
  }
});
